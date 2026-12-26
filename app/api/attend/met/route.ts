import { NextResponse } from "next/server"
import type { Met } from "@/lib/api-types"
import { type Discipling, eveningOnFile, NEEDS_UPDATE, onTopOf, readMeeting, saveMeeting } from "@/lib/discipling"
import { leads } from "@/lib/discipling-rules"
import { circleOf, loadEverything, toMyMeeting } from "@/lib/my-circle"
import { pinGate } from "@/lib/pin-gate"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { throttle, tooMany } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

/**
 * "We met", from someone who disciples others or helps lead a Lifeline, on their
 * own page and with their own PIN. They needn't be a core leader, so it only
 * takes meetings with their own people.
 *
 * POST   { memberId, pin, id, day, people, lifelineId, studyId, passage } -> { circle }
 * DELETE { memberId, pin, id }                                            -> { circle }
 *
 * Both can be sent again after a lost reply, and leave things as one would have.
 * With { was }, how it was when they began, only what they changed is saved.
 *
 * A Lifeline's evening is one meeting, for everyone who leads or helps lead it to
 * put right. When one of them was first, theirs comes back: 409, ON_FILE,
 * { meeting }.
 */

const refuse = (error: string, status: number) => NextResponse.json({ error }, { status })

async function read(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  return { body, memberId: isUuid(body.memberId) ? body.memberId : null, pin: typeof body.pin === "string" ? body.pin : "" }
}

/** Everyone this person may say they met with, there or one on one. */
function theirPeople({ links, lifelines }: Discipling, memberId: string, lifelineId: string | null): Set<string> {
  if (!lifelineId) {
    return new Set(links.filter((link) => link.kind === "disciple" && link.disciplerId === memberId).map((link) => link.discipleId))
  }
  const people = lifelines.find((one) => one.id === lifelineId && one.active)?.people ?? []
  const theyLead = people.some((one) => one.memberId === memberId && leads(one.role))
  return new Set(theyLead ? people.map((one) => one.memberId) : [])
}

/**
 * Why they may not touch what's on file, or null. One on one, it's for whoever
 * recorded it. A Lifeline's evening is for whoever leads it now, or helps to.
 */
function notTheirs(onFile: Met, memberId: string, discipling: Discipling): string | null {
  if (!onFile.lifelineId) return onFile.recordedBy === memberId ? null : "Only the person who saved this can change it."
  return theirPeople(discipling, memberId, onFile.lifelineId).has(memberId) ? null : "You don't lead this Lifeline anymore. A leader can change this for you."
}

/** Nobody meets this often. A script could fill what everyone's page has to read. */
const A_DAY = 40

export async function POST(request: Request) {
  const { body, memberId, pin } = await read(request)
  if (!memberId || !pin) return refuse("Type your PIN.", 400)
  const { meeting, problem } = await readMeeting(body)
  if (!meeting) return refuse(problem, 400)

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused

  try {
    const everything = await loadEverything(supabase)
    const { discipling } = everything
    if (!discipling.enabled) return refuse(NEEDS_UPDATE, 409)
    const enough = await throttle(supabase, { scope: "met", id: memberId, limit: A_DAY, windowSeconds: 24 * 60 * 60 })
    if (!enough.ok) return tooMany(enough, "meetings")
    const before = discipling.met.find((one) => one.id === meeting.id)
    const denied = before && (before.lifelineId === meeting.lifelineId ? notTheirs(before, memberId, discipling) : "Close this and open it again.")
    if (denied) return refuse(denied, 403)
    // Whoever is on file for it stays welcome: they may have visited that evening, or left since.
    const theirs = new Set([...theirPeople(discipling, memberId, meeting.lifelineId), ...(before?.people ?? [])])
    if (!meeting.people.every((person) => theirs.has(person))) {
      return refuse("Your group has changed since you opened this page. Lock it, open it again, and then save this.", 403)
    }

    const now = before ? onTopOf(before, meeting) : meeting
    const failed = await saveMeeting(supabase, now, { ledBy: memberId, by: memberId })
    if (failed) {
      const onFile = failed.taken ? await eveningOnFile(supabase, now) : null
      const theirs = onFile && { code: "ON_FILE", meeting: toMyMeeting(onFile, memberId, everything) }
      return NextResponse.json({ error: failed.error, ...theirs }, { status: failed.status })
    }
    // It's saved. From here nothing can fail and make it look as if it weren't.
    const { id, day, people, lifelineId, studyId, passage } = now
    const { ledBy, recordedBy } = before ?? { ledBy: memberId, recordedBy: memberId }
    const mine = { id, day, people, lifelineId, studyId, passage, ledBy, recordedBy }
    const met = [mine, ...discipling.met.filter((one) => one.id !== id)]
    met.sort((a, b) => b.day.localeCompare(a.day))
    return NextResponse.json({ ok: true, circle: circleOf(memberId, { ...everything, discipling: { ...discipling, met } }) })
  } catch (error) {
    console.error("my meeting error:", error)
    return refuse("Couldn't save that. Please try again.", 500)
  }
}

export async function DELETE(request: Request) {
  const { body, memberId, pin } = await read(request)
  if (!memberId || !pin) return refuse("Type your PIN.", 400)
  const { id } = body
  if (!isUuid(id)) return refuse("Couldn't undo that. Please try again.", 400)

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, memberId, pin)
  if (refused) return refused

  try {
    const everything = await loadEverything(supabase)
    const { discipling } = everything
    if (!discipling.enabled) return refuse(NEEDS_UPDATE, 409)
    const onFile = discipling.met.find((one) => one.id === id)
    // Not there means that it's done already, and only the reply got lost.
    if (onFile) {
      const denied = notTheirs(onFile, memberId, discipling)
      if (denied) return refuse(denied, 403)
      const { error } = await supabase.from("meetups").delete().eq("id", id)
      if (error) throw new Error(error.message)
    }
    const met = discipling.met.filter((one) => one.id !== id)
    return NextResponse.json({ ok: true, circle: circleOf(memberId, { ...everything, discipling: { ...discipling, met } }) })
  } catch (error) {
    console.error("my meeting undo error:", error)
    return refuse("Couldn't undo that. Please try again.", 500)
  }
}
