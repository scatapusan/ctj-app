import { NextResponse } from "next/server"
import { manilaDay } from "@/lib/manila"
import { fingerprint, forgetOld, lastDayFrom, noRoom, notSaved, readWords } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * An update from the phone that wrote the prayer: { id, prayerId, key, phone,
 * words, answered }. A leader reads it first, like the prayer. It keeps the
 * prayer here for another 30 days.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const { id, prayerId, key, phone } = body
  if (!isUuid(id) || !isUuid(prayerId) || !isUuid(key) || !isUuid(phone)) {
    return NextResponse.json({ error: "That didn't work. Please go back and write it again." }, { status: 400 })
  }
  const { words, problem } = readWords(body.words)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const refused = await noRoom(supabase, request, phone, words)
  if (refused) return refused

  const today = manilaDay()
  // The key opens it, and it's here for longer now, in one step.
  const { data: prayer, error: missing } = await supabase
    .from("prayers")
    .update({ last_day: lastDayFrom(today) })
    .eq("id", prayerId)
    .eq("key_hash", fingerprint(key))
    .gte("last_day", today)
    .select("id")
    .maybeSingle()
  if (missing) return notSaved("find a prayer to add to", missing)
  if (!prayer) return NextResponse.json({ error: "That prayer isn't here anymore. You can write a new one." }, { status: 404 })

  const answered = body.answered === true
  const { error } = await supabase.from("prayer_updates").insert({ id, prayer_id: prayerId, words, answered, written_on: today })
  if (error?.code === "23505") {
    const again = await supabase.from("prayer_updates").update({ words, answered }).eq("id", id).eq("prayer_id", prayerId).eq("place", "waiting")
    if (again.error) return notSaved("save an update again", again.error)
  } else if (error) return notSaved("save an update", error)
  forgetOld(supabase)
  return NextResponse.json({ ok: true })
}
