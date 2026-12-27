import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole, requireRoleOrScreen } from "@/lib/admin-auth"
import type { AdminRole } from "@/lib/admin-session"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { cleanEventInput, isLessonGone, LESSON_GONE, writeEvent } from "@/lib/event-input"
import { fetchAll } from "@/lib/fetch-all"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { loadEvents, toEventRow } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/** Every event with who came and who only signed up, newest first. Admin or core. */
export async function GET() {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [events, attendance, probe, studyProbe] = await Promise.all([
      loadEvents(supabase),
      fetchAll<{ id: string; event_id: string; status: string | null }>((from, to) =>
        supabase
          .from("attendance")
          .select("id, event_id, status")
          .order("id")
          .range(from, to)
          .returns<{ id: string; event_id: string; status: string | null }[]>(),
      ),
      supabase.from("events").select("start_time").limit(1),
      supabase.from("events").select("study_id").limit(1),
    ])
    const counts = countByEvent(attendance)
    const today = manilaDay()
    return NextResponse.json({
      today,
      now: Date.now(),
      events: events.map((event) => toConsoleEvent(event, counts.get(event.id), today)),
      /** Time and place need the follow-ups migration. */
      hasDetails: !isMissing(probe.error),
      /** What we're studying needs the discipleship and Bible study migration. */
      hasStudy: !isMissing(studyProbe.error),
    })
  } catch (error) {
    console.error("events list error:", error)
    return NextResponse.json({ error: "Couldn't load events. Please try again." }, { status: 500 })
  }
}

/** How long a form may still be trying to save the event it made. */
const STILL_SAVING_MS = 60 * 60 * 1000

/**
 * The same form again: its first try was saved, and the reply got lost. The
 * event takes what the form says now. Only one made this recently can be such
 * an event. Any other is changed on its own page, by whoever may change it.
 */
function saveAgain(supabase: SupabaseClient, id: unknown, values: Record<string, unknown>, role: AdminRole) {
  const since = new Date(Date.now() - STILL_SAVING_MS).toISOString()
  return writeEvent((fields) => {
    const made = supabase.from("events").update(fields).eq("id", id).gte("created_at", since)
    return (role === "admin" ? made : made.neq("registration_mode", "retreat")).select("*").maybeSingle()
  }, values)
}

/**
 * Create an event, with the id its form was given when it opened. Core leaders
 * can add ordinary ones: when only two admins could, the door had nothing to
 * open on the days both forgot. A retreat collects minors' details, so opening
 * one stays with admins.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { role } = guard.session

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, problem } = await cleanEventInput(body, { creating: true })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (values.registration_mode === "retreat" && role !== "admin") {
    return NextResponse.json({ error: "Only an admin can open a retreat." }, { status: 403 })
  }

  const supabase = createRouteHandlerClient()
  const id = isUuid(body.id) ? body.id : undefined
  const made = await writeEvent((fields) => supabase.from("events").insert({ ...fields, id }).select("*").single(), values)
  const { data, error } = made.error?.code === "23505" ? await saveAgain(supabase, id, values, role) : made
  if (isLessonGone(error)) return NextResponse.json({ error: LESSON_GONE }, { status: 409 })
  if (error) {
    console.error("event create error:", error.message)
    return NextResponse.json({ error: "Couldn't create the event. Please try again." }, { status: 500 })
  }
  if (!data) {
    return NextResponse.json({ error: "That event is saved already. Close this, then open it from Events to change it." }, { status: 409 })
  }
  return NextResponse.json({ ok: true, event: toConsoleEvent(toEventRow(data), undefined, manilaDay()) })
}
