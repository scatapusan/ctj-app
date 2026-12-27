import type { ConsoleEvent } from "@/lib/api-types"
import type { EventRow, Roster } from "@/lib/roster"
import { came, isListComplete, onRecord } from "@/lib/insights"
import { isToCome, momentOf, onNow } from "@/lib/on-now"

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

const timed = <T extends ConsoleEvent>(event: T) => ({ ...event, closed: event.doorClosedAt !== null })

/**
 * What's on now, also when it began last night. One whose door a leader has closed
 * makes way for the next. Home, the door and Records all ask here: a leader who
 * came from one to the other would mark the morning's people at the afternoon's
 * event.
 */
export function todaysEvent(events: ConsoleEvent[], now: Date = new Date()): ConsoleEvent | null {
  // By their names first, so that Home and the Door choose the same one of two that begin together.
  const shown = events.filter((event) => event.visible).sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  const today = shown.filter((event) => event.phase === "today").sort(byStart)
  // By this laptop's clock, and if that one is wrong, by the day the server has.
  const [byClock] = onNow(shown.filter((event) => !event.doorClosedAt), now)
  return byClock ?? today.find((event) => !event.doorClosedAt) ?? today.at(-1) ?? null
}

/** Whether people are arriving at it, or in the middle of it. */
export const isOnNow = (event: ConsoleEvent, now: Date = new Date()) => momentOf(timed(event), now) === "on"

/** Or could be: it's that day, or the night after it, and nobody has said when it begins. */
export const couldBeOnNow = (event: ConsoleEvent, now: Date = new Date()) => ["on", "today"].includes(momentOf(timed(event), now))

/** Whether nobody can be on their way to it anymore. */
export const isOverNow = (event: ConsoleEvent, now: Date = new Date()) => !isToCome(timed(event), now)

/**
 * For a page that was left open at an event that's over, or is about another
 * day: the one people are at now, or later today. When two are on at once, it's
 * the one that began later: people may be coming for that by now. The big screen
 * has no other way to change its event, and whoever scans it goes on that one's
 * list, so it wants to hear of `anyThatIsOn`: also this morning's, when it shows
 * this evening's, and one of today that has no time.
 */
export function anotherIsOn(event: ConsoleEvent, events: ConsoleEvent[], now: Date = new Date(), { anyThatIsOn = false } = {}): ConsoleEvent | null {
  const other = todaysEvent(events.filter((one) => one.id !== event.id), now)
  if (!isOverNow(event, now)) {
    if (!other) return null
    if (anyThatIsOn) return couldBeOnNow(other, now) ? other : null
    return isOnNow(other, now) && isOnNow(event, now) && byStart(event, other) < 0 ? other : null
  }
  // From one that's over to another that's over is no help. By the day alone, when this laptop's clock is wrong.
  return other && (isToCome(timed(other), now) || (event.phase !== "today" && other.phase === "today" && !other.doorClosedAt)) ? other : null
}

/** 'Evening Worship is on right now.' */
export const whenIsIt = (event: ConsoleEvent, now: Date = new Date()) => (isOnNow(event, now) ? "on right now" : event.phase === "today" ? "today" : "tonight")
