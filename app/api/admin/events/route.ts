import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { cleanEventInput, writeEvent } from "@/lib/event-input"
import { fetchAll } from "@/lib/fetch-all"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { loadEvents, toEventRow } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/** Every event with who came and who only signed up, newest first. Admin or core. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [events, attendance, probe] = await Promise.all([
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
    ])
    const counts = countByEvent(attendance)
    const today = manilaDay()
    return NextResponse.json({
      today,
      events: events.map((event) => toConsoleEvent(event, counts.get(event.id), today)),
      /** Time and place need the follow-ups migration. */
      hasDetails: !isMissing(probe.error),
    })
  } catch (error) {
    console.error("events list error:", error)
    return NextResponse.json({ error: "Couldn't load events. Please try again." }, { status: 500 })
  }
}

/**
 * Create an event. Core leaders can add ordinary ones: when only two admins
 * could, the door had nothing to open on the days both forgot. A retreat
 * collects minors' details, so opening one stays with admins.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, problem } = cleanEventInput(body, { creating: true })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (values.registration_mode === "retreat" && guard.session.role !== "admin") {
    return NextResponse.json({ error: "Only an admin can open a retreat." }, { status: 403 })
  }

  const supabase = createRouteHandlerClient()
  const { data, error } = await writeEvent((fields) => supabase.from("events").insert(fields).select("*").single(), values)
  if (error) {
    console.error("event create error:", error.message)
    return NextResponse.json({ error: "Couldn't create the event. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, event: toConsoleEvent(toEventRow(data!), undefined, manilaDay()) })
}
