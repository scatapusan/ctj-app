import { NextResponse } from "next/server"
import { manilaDay } from "@/lib/manila"
import type { WallResponse } from "@/lib/prayer-types"
import { fingerprint, forgetOld, lastDayFrom, loadPrayers, logProblem, noRoom, notSaved, readWords, wallOf } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

export const dynamic = "force-dynamic"

/** What's on the wall. */
export async function GET() {
  try {
    const { enabled, today, prayers } = await loadPrayers(createRouteHandlerClient())
    return NextResponse.json({ enabled, today, prayers: wallOf(prayers, today) } satisfies WallResponse)
  } catch (error) {
    logProblem("load the wall", error)
    return NextResponse.json({ error: "We couldn't load the prayers. Please try again." }, { status: 500 })
  }
}

/**
 * Something to pray for, or to thank God for. Anyone may write, and nobody can
 * find out who did: see lib/prayers.ts.
 *
 * { id, key, phone, kind, words, audience }. The form makes the id and the key
 * when it opens, so a second try after a lost reply is the same prayer. `phone`
 * is a random number for counting, a new one every day.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const { id, key, phone, kind, audience } = body
  if (!isUuid(id) || !isUuid(key) || !isUuid(phone) || !(kind === "ask" || kind === "thanks") || !(audience === "everyone" || audience === "leaders")) {
    return NextResponse.json({ error: "That didn't work. Please go back and write it again." }, { status: 400 })
  }
  const { words, problem } = readWords(body.words)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const refused = await noRoom(supabase, request, phone, words)
  if (refused) return refused

  const today = manilaDay()
  const key_hash = fingerprint(key)
  const { error } = await supabase.from("prayers").insert({ id, key_hash, kind, words, audience, written_on: today, last_day: lastDayFrom(today) })
  if (error?.code === "23505") {
    // Sent before, and the reply got lost. They may have changed a word since. Once a leader has read it, it stays as it was read.
    const again = await supabase.from("prayers").update({ kind, words, audience }).eq("id", id).eq("key_hash", key_hash).eq("place", "waiting")
    if (again.error) return notSaved("save a prayer again", again.error)
  } else if (error) return notSaved("save a prayer", error)
  forgetOld(supabase)
  return NextResponse.json({ ok: true })
}

/** Take it down for good, with its updates: { id, key }. The answer is the same when it's gone already, or the key is wrong. */
export async function DELETE(request: Request) {
  const { id, key } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  if (isUuid(id) && isUuid(key)) {
    const { error } = await createRouteHandlerClient().from("prayers").delete().eq("id", id).eq("key_hash", fingerprint(key))
    if (error) return notSaved("take a prayer down", error)
  }
  return NextResponse.json({ ok: true })
}
