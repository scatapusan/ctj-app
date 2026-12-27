import { NextResponse } from "next/server"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { circleOf, loadEverything } from "@/lib/my-circle"
import { pinGate } from "@/lib/pin-gate"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { readTalk, saveTalk } from "@/lib/talks"
import { throttle, tooMany } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

/**
 * "We talked", from someone who disciples others, on their own page and with
 * their own PIN. They needn't be a core leader, so it's only about their own
 * disciples. It keeps the day, and nothing they said.
 *
 * POST   { memberId, pin, id, personId, day } -> { id, day, circle }. { now: true } is today
 * DELETE { memberId, pin, id }                -> { circle }
 *
 * Both can be sent again after a lost reply, and leave things as one would have.
 * It's one talk a day, so the id that comes back can be an earlier one.
 */

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

/** Nobody talks with this many disciples in a day. A script could fill what every leader's page has to read. */
const A_DAY = 40

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { memberId, pin } = body
  if (!isUuid(memberId) || typeof pin !== "string" || !pin) return refuse("Type your PIN.", 400)
  const talk = readTalk({ ...body, how: "talked" }, manilaDay())
  if (!talk) return refuse("Couldn't save that.", 400)

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused
  try {
    const everything = await loadEverything(supabase)
    const { enabled, links } = everything.discipling
    if (!enabled) return refuse(NEEDS_UPDATE, 409)
    if (!links.some((link) => link.kind === "disciple" && link.disciplerId === memberId && link.discipleId === talk.personId)) {
      return refuse("Your disciples have changed since you opened this page. Lock it, and open it again.", 403)
    }
    const enough = await throttle(supabase, { scope: "talked", id: memberId, limit: A_DAY, windowSeconds: 24 * 60 * 60 })
    if (!enough.ok) return tooMany(enough, "talks")

    const { id, error } = await saveTalk(supabase, memberId, talk)
    if (isMissing(error)) return refuse(NEEDS_UPDATE, 409)
    if (error) throw new Error(error.message)
    const row = { id, member_id: talk.personId, leader_id: memberId, talked_on: talk.day, how: talk.how }
    const talks = [row, ...everything.talks.filter((one) => one.id !== row.id)].sort((a, b) => b.talked_on.localeCompare(a.talked_on))
    return NextResponse.json({ ok: true, id, day: talk.day, circle: circleOf(memberId, { ...everything, talks }) })
  } catch (error) {
    console.error("my talk error:", error)
    return refuse("Couldn't save that. Please try again.", 500)
  }
}

export async function DELETE(request: Request) {
  const { memberId, pin, id } = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(memberId) || typeof pin !== "string" || !pin) return refuse("Type your PIN.", 400)
  if (!isUuid(id)) return refuse("Couldn't undo that. Please try again.", 400)

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused
  try {
    // Only their own. Not there means that it's done already, and only the reply got lost.
    const { error } = await supabase.from("talks").delete().eq("id", id).eq("leader_id", memberId)
    if (error && !isMissing(error)) throw new Error(error.message)
    return NextResponse.json({ ok: true, circle: circleOf(memberId, await loadEverything(supabase)) })
  } catch (error) {
    console.error("my talk undo error:", error)
    return refuse("Couldn't undo that. Please try again.", 500)
  }
}
