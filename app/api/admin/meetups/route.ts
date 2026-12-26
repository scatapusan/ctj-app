import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import type { AdminSession } from "@/lib/admin-session"
import { afterResponse } from "@/lib/after-response"
import type { Met } from "@/lib/api-types"
import { pushWalksToSheets } from "@/lib/attend-sheets"
import { ALREADY_RECORDED, eveningOnFile, ledByFor, loadDiscipling, NEEDS_UPDATE, onTopOf, readMeeting, saveMeeting } from "@/lib/discipling"
import { saveWhoComes } from "@/lib/lifeline-people"
import { mayChange } from "@/lib/meetup-access"
import { putOnFile, readNewcomers } from "@/lib/new-person"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { onlyUuids } from "@/lib/validate"

/**
 * "We met": { id, day, people, lifelineId, studyId, passage }. Sending the same
 * id again changes who was there and what they read. With { was }, how it was on
 * their phone when they began, only what they changed.
 *
 * At a Lifeline, others may have been there than the people in it. Those in
 * { join } come from now on, the rest were visiting. { newcomers } has whoever
 * isn't on file yet: they go on file with the meeting, and not before. { leave }
 * takes people out of the Lifeline again, for Undo.
 *
 * A Lifeline's evening is one meeting. When another leader was first, whoever may
 * change theirs gets it back (409, ON_FILE, { meeting }), to change that one.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { meeting, problem } = await readMeeting(body)
  if (!meeting) return NextResponse.json({ error: problem }, { status: 400 })
  const { newcomers, problem: unclear } = readNewcomers(body.newcomers)
  if (unclear) return NextResponse.json({ error: unclear }, { status: 400 })

  const { session } = guard
  const supabase = createRouteHandlerClient()
  try {
    const refused = await mayChange(supabase, meeting.id, session)
    if (refused && refused.status !== 404) return NextResponse.json({ error: refused.error }, { status: refused.status })

    const { lifelineId } = meeting
    if (!lifelineId) {
      // One on one: whoever records it is the other one.
      meeting.people = meeting.people.filter((person) => person !== session.memberId)
      if (meeting.people.length === 0) return NextResponse.json({ error: "Choose who you met with." }, { status: 400 })
      const failed = await saveMeeting(supabase, meeting, { ledBy: session.memberId, by: session.memberId })
      return failed ? NextResponse.json({ error: failed.error }, { status: failed.status }) : NextResponse.json({ ok: true })
    }

    const { enabled, lifelines, met } = await loadDiscipling(supabase)
    if (!enabled) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
    const lifeline = lifelines.find((one) => one.id === lifelineId)
    if (!lifeline) return NextResponse.json({ error: "That Lifeline no longer exists." }, { status: 404 })
    const known = met.find((one) => one.id === meeting.id)
    const now = known ? onTopOf(known, meeting) : meeting
    const first = met.find((one) => one.lifelineId === lifelineId && one.day === now.day && one.id !== now.id)
    if (first) return onFileAlready(supabase, first, session)

    const wereThere = (ids: unknown) => onlyUuids(ids).filter((one) => meeting.people.includes(one))
    const added = await putOnFile(supabase, newcomers.filter((one) => meeting.people.includes(one.id)))
    const failed = await saveMeeting(supabase, now, { ledBy: ledByFor(lifeline, session.memberId), by: session.memberId })
    const join = failed ? [] : wereThere(body.join)
    // Whoever joins gets to the Google Sheet with the rest of the Lifeline.
    afterResponse(() => pushWalksToSheets(added.filter((one) => !join.includes(one))))
    if (failed?.taken) return onFileAlready(supabase, await eveningOnFile(supabase, now), session)
    if (failed) return NextResponse.json({ error: failed.error }, { status: failed.status })
    await saveWhoComes(supabase, lifelineId, { join, leave: onlyUuids(body.leave) })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("meeting error:", error)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
}

async function onFileAlready(supabase: SupabaseClient, first: Met | null, session: AdminSession) {
  const theirs = first && !(await mayChange(supabase, first.id, session)) ? { code: "ON_FILE", meeting: first } : {}
  return NextResponse.json({ error: ALREADY_RECORDED, ...theirs }, { status: 409 })
}
