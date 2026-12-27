import type { ConsoleEvent } from "@/lib/api-types"
import type { EventRow, Roster } from "@/lib/roster"
import { came, isListComplete, onRecord } from "@/lib/insights"
import { momentOf, onNow } from "@/lib/on-now"

/** Attended and signed-up counts per event. Never added together: signing up isn't coming. */
export function countByEvent(attendance: { event_id: string; status?: string | null }[]) {
  const counts = new Map<string, { attended: number; registered: number }>()
  for (const row of attendance) {
    const count = counts.get(row.event_id) ?? { attended: 0, registered: 0 }
    if (came(row)) count.attended++
    else count.registered++
    counts.set(row.event_id, count)
  }
  return counts
}

export function toConsoleEvent(
  event: EventRow,
  counts: { attended: number; registered: number } | undefined,
  today: string,
): ConsoleEvent {
  const attended = counts?.attended ?? 0
  const registered = onRecord({ status: "registered" }, event, today) ? (counts?.registered ?? 0) : 0
  return {
    id: event.id,
    name: event.name,
    description: event.description,
    day: event.event_date,
    startTime: event.start_time,
    location: event.location,
    mode: event.registration_mode === "retreat" ? "retreat" : "checkin",
    visible: event.is_active,
    phase: event.event_date === today ? "today" : event.event_date > today ? "upcoming" : "past",
    attended,
    registered,
    headcount: event.headcount,
    doorClosedAt: event.door_closed_at,
    doorClosedBy: event.door_closed_by,
    complete: isListComplete(event.headcount, attended),
    studyId: event.study_id,
    passage: event.passage,
  }
}

export function consoleEvents(roster: Pick<Roster, "events" | "attendance" | "today">): Map<string, ConsoleEvent> {
  const counts = countByEvent(roster.attendance)
  return new Map(roster.events.map((event) => [event.id, toConsoleEvent(event, counts.get(event.id), roster.today)]))
}

/** The first to come first, two on one day by when they start. */
export const byStart = (a: ConsoleEvent, b: ConsoleEvent) =>
  a.day.localeCompare(b.day) || (a.startTime ?? "").localeCompare(b.startTime ?? "") || b.id.localeCompare(a.id)

/**
 * What's on now, also when it began last night. One whose door a leader has closed
 * makes way for the next. Home, the door and Records all ask here: a leader who
 * came from one to the other would mark the morning's people at the afternoon's
 * event.
 */
export function todaysEvent(events: ConsoleEvent[], now: Date = new Date()): ConsoleEvent | null {
  const shown = events.filter((event) => event.visible)
  const today = shown.filter((event) => event.phase === "today").sort(byStart)
  // By this laptop's clock, and if that one is wrong, by the day the server has.
  const byClock = onNow(shown.filter((event) => !event.doorClosedAt), now)[0]
  return byClock ?? today.find((event) => !event.doorClosedAt) ?? today.at(-1) ?? null
}

/** For a page that's about an event of another day: the one that's on now. */
export function anotherIsOn(event: ConsoleEvent, events: ConsoleEvent[], now: Date = new Date()): ConsoleEvent | null {
  if (event.phase === "today" || momentOf(event, now) === "on") return null
  return todaysEvent(events.filter((one) => one.id !== event.id), now)
}
