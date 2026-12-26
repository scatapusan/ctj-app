import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { ledByFor, loadDiscipling, NEEDS_UPDATE, readMeeting, saveMeeting } from "@/lib/discipling"
import { mayChange } from "@/lib/meetup-access"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/**
 * "We met": { id, day, people, lifelineId, studyId, passage }. Sending the same
 * id again changes who was there and what they read.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { meeting, problem } = await readMeeting((await request.json().catch(() => ({}))) as Record<string, unknown>)
  if (!meeting) return NextResponse.json({ error: problem }, { status: 400 })

  const { session } = guard
  const supabase = createRouteHandlerClient()
  try {
    const refused = await mayChange(supabase, meeting.id, session)
    if (refused && refused.status !== 404) return NextResponse.json({ error: refused.error }, { status: refused.status })

    let ledBy: string | null = session.memberId
    if (meeting.lifelineId) {
      const { enabled, lifelines } = await loadDiscipling(supabase)
      if (!enabled) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
      const lifeline = lifelines.find((one) => one.id === meeting.lifelineId)
      if (!lifeline) return NextResponse.json({ error: "That Lifeline no longer exists." }, { status: 404 })
      ledBy = ledByFor(lifeline, session.memberId)
    } else {
      // One on one: whoever records it is the other one.
      meeting.people = meeting.people.filter((person) => person !== session.memberId)
      if (meeting.people.length === 0) return NextResponse.json({ error: "Choose who you met with." }, { status: 400 })
    }
    const failed = await saveMeeting(supabase, meeting, { ledBy, by: session.memberId })
    return failed ? NextResponse.json({ error: failed.error }, { status: failed.status }) : NextResponse.json({ ok: true })
  } catch (error) {
    console.error("meeting error:", error)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
}
