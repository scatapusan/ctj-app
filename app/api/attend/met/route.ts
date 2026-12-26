import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { type Discipling, NEEDS_UPDATE, readMeeting, saveMeeting } from "@/lib/discipling"
import { leads } from "@/lib/discipling-rules"
import { circleOf, loadEverything } from "@/lib/my-circle"
import { pinGate } from "@/lib/pin-gate"
import { createRouteHandlerClient } from "@/lib/supabase-server"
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

/** Whether somebody else recorded this meeting. */
async function isSomeoneElses(supabase: SupabaseClient, meetupId: string, memberId: string): Promise<boolean> {
  const { data, error } = await supabase.from("meetups").select("created_by").eq("id", meetupId).maybeSingle()
  if (error) throw new Error(error.message)
  return data !== null && data.created_by !== memberId
}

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
    if (await isSomeoneElses(supabase, meeting.id, memberId)) return refuse("Only the person who saved this can change it.", 403)
    const theirs = theirPeople(discipling, memberId, meeting.lifelineId)
    if (!meeting.people.every((person) => theirs.has(person))) {
      return refuse("Your group has changed since you opened this page. Lock it, open it again, and then save this.", 403)
    }

    const failed = await saveMeeting(supabase, meeting, { ledBy: memberId, by: memberId })
    if (failed) return refuse(failed.error, failed.status)
    // It's saved. From here nothing can fail and make it look as if it weren't.
    const { id, day, people, lifelineId, studyId, passage } = meeting
    const mine = { id, day, people, lifelineId, studyId, passage, ledBy: memberId, recordedBy: memberId }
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
    if (await isSomeoneElses(supabase, id, memberId)) return refuse("Only the person who saved this can take it back.", 403)

    const { error } = await supabase.from("meetups").delete().eq("id", id).eq("created_by", memberId)
    if (error) throw new Error(error.message)
    const met = discipling.met.filter((one) => one.id !== id)
    return NextResponse.json({ ok: true, circle: circleOf(memberId, { ...everything, discipling: { ...discipling, met } }) })
  } catch (error) {
    console.error("my meeting undo error:", error)
    return refuse("Couldn't undo that. Please try again.", 500)
  }
}
