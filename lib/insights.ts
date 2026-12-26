import { APP_OPENED } from "@/lib/imported"
import { addDays, ageOn, daysBetween, manilaDay, nextBirthday } from "@/lib/manila"

/**
 * What the attendance record can honestly say about people.
 *
 * Two rules shape everything here.
 *
 * 1. Count fellowships, not weeks. The ministry gathers about once a month, so
 *    "hasn't been here in three weeks" means nothing.
 *
 * 2. Not on the list is not the same as not there. In September and November
 *    about ten names were recorded at events of twenty to fifty people. Read
 *    naively, that says most of the ministry stopped coming, and a leader who
 *    messages "we missed you" to someone who was there has lost their trust.
 *    So a fellowship only counts as MISSED when its door list was complete:
 *    someone counted the room, and the two numbers nearly match.
 *
 * Pure functions over plain rows, so the rules can be tested without a
 * database and read by someone who isn't an engineer.
 */

export interface InsightEvent {
  id: string
  name: string
  event_date: string
  registration_mode?: string | null
  /** People counted in the room when the door was closed. */
  headcount?: number | null
}

export interface InsightAttendance {
  member_id: string
  event_id: string
  /** Rows written before the retreat migration have no status; all were real check-ins. */
  status?: string | null
}

export interface MemberProgress {
  /** Events attended. */
  steps: number
  first: InsightEvent | null
  last: InsightEvent | null
  /** Fellowships since then that we know they weren't at. */
  missed: number
  /** Fellowships since then where the list was incomplete, so we don't know. */
  unsure: number
  /** How many events back they were last seen. 0 = the latest one. */
  eventsAgo: number
}

/** People counted and names on the list may differ by this much and still be "complete". */
export function allowedGap(headcount: number): number {
  return Math.max(2, Math.ceil(headcount * 0.1))
}

/**
 * Either way: far more names than people means the room was counted after many
 * had gone home, and that number can't say who was missing.
 */
export function isListComplete(headcount: number | null | undefined, names: number): boolean {
  return typeof headcount === "number" && Math.abs(headcount - names) <= allowedGap(headcount)
}

/** Came means marked attended. Signing up is not coming. */
export function came(row: Pick<InsightAttendance, "status">): boolean {
  return (row.status ?? "attended") === "attended"
}

/**
 * Whether a row belongs on a list of what happened. Saying "I'm coming" to a
 * fellowship is only that: once it's over, who said so and didn't make it is
 * nobody's business. A retreat's sign-ups stay, with everything they answered.
 */
export function onRecord(
  row: Pick<InsightAttendance, "status">,
  event: Pick<InsightEvent, "event_date" | "registration_mode">,
  today: string,
): boolean {
  return came(row) || event.registration_mode === "retreat" || event.event_date >= today
}

export interface Timeline {
  /** Events that actually happened: on or before today, with someone there. Oldest first. */
  held: InsightEvent[]
  attendees: (eventId: string) => string[]
  attendedCount: (eventId: string) => number
  isComplete: (eventId: string) => boolean
  /** New faces: this was their first event, and it's what put them on file. */
  firstTimers: (eventId: string) => string[]
  progress: (memberId: string) => MemberProgress
  /** What someone needs from a leader. The one answer every screen uses. */
  care: (memberId: string) => CareKind
}

/** How long after an event a leader may still be adding who was there. */
const ADDED_AFTER_DAYS = 14

export function buildTimeline(
  events: InsightEvent[],
  attendance: InsightAttendance[],
  {
    today = manilaDay(),
    joinedOn,
    metLately,
  }: {
    today?: string
    /**
     * The day each member's record was created. Someone brought over from the
     * old app who checks in here for the first time is not a first-timer.
     */
    joinedOn?: Map<string, string>
    /** Who has met with their discipler or Lifeline in the last few weeks. */
    metLately?: Set<string>
  } = {},
): Timeline {
  const byEvent = new Map<string, Set<string>>()
  for (const row of attendance) {
    if (!came(row)) continue
    const people = byEvent.get(row.event_id) ?? new Set<string>()
    people.add(row.member_id)
    byEvent.set(row.event_id, people)
  }

  const held = events
    .filter((event) => event.event_date.slice(0, 10) <= today && byEvent.has(event.id))
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || a.id.localeCompare(b.id))

  const attendedCount = (eventId: string) => byEvent.get(eventId)?.size ?? 0
  const complete = new Set(held.filter((e) => isListComplete(e.headcount, attendedCount(e.id))).map((e) => e.id))

  const firstEventOf = new Map<string, InsightEvent>()
  for (const event of held) {
    for (const memberId of byEvent.get(event.id)!) {
      if (!firstEventOf.has(memberId)) firstEventOf.set(memberId, event)
    }
  }

  /** Whether their first event here was their first event, or only the first one we have. */
  function wasNew(memberId: string): boolean {
    const first = firstEventOf.get(memberId)
    if (!first) return false
    const joined = joinedOn?.get(memberId)
    // Nobody who was put on file since the app opened had been coming before that.
    if (!joined || joined >= APP_OPENED) return true
    // The others were brought over from the old app, all but the few who came for the first time just then.
    return joined >= addDays(first.event_date, -1) && joined <= addDays(first.event_date, ADDED_AFTER_DAYS)
  }

  const firstTimers = (eventId: string) =>
    [...(byEvent.get(eventId) ?? [])].filter((memberId) => firstEventOf.get(memberId)?.id === eventId && wasNew(memberId))

  function progress(memberId: string): MemberProgress {
    const attended = held.map((event) => byEvent.get(event.id)!.has(memberId))
    const lastIndex = attended.lastIndexOf(true)
    if (lastIndex === -1) return { steps: 0, first: null, last: null, missed: 0, unsure: 0, eventsAgo: 0 }

    // What happened since. Today's event isn't over, so not being there yet
    // means nothing. A retreat takes planning and a parent's yes, so not going
    // is never "missed".
    const since = held
      .slice(lastIndex + 1)
      .filter((event) => event.event_date.slice(0, 10) < today && event.registration_mode !== "retreat")
    const missed = since.filter((event) => complete.has(event.id)).length
    return {
      steps: attended.filter(Boolean).length,
      first: held[attended.indexOf(true)],
      last: held[lastIndex],
      missed,
      unsure: since.length - missed,
      eventsAgo: since.length,
    }
  }

  function care(memberId: string): CareKind {
    const kind = careKind(progress(memberId))
    // Someone from the old app isn't new just because their first tap here is.
    if (kind === "first-timer" && !wasNew(memberId)) return "steady"
    // "We haven't seen you" would be news to someone who was at a Lifeline on Friday.
    return (kind === "missing" || kind === "unsure") && metLately?.has(memberId) ? "steady" : kind
  }

  return {
    held,
    attendees: (eventId) => [...(byEvent.get(eventId) ?? [])],
    attendedCount,
    isComplete: (eventId) => complete.has(eventId),
    firstTimers,
    progress,
    care,
  }
}

/**
 * Where someone is, from a leader's point of view.
 *   first-timer — came once, and there has been one fellowship since at most. Welcome them.
 *   missing     — came, then missed two complete fellowships.
 *   unsure      — same, but the lists weren't complete, so they may have been there.
 *   away        — not seen for a long time. Not a to-do for this week.
 *   steady      — everyone else who has ever come, and anyone who has met with a leader lately.
 *   never       — has a profile but no attendance on record.
 */
export type CareKind = "first-timer" | "missing" | "unsure" | "away" | "steady" | "never"

export const MISSED_BEFORE_CARE = 2
const LONG_AGO = 6

export function careKind({ steps, missed, unsure, eventsAgo }: MemberProgress): CareKind {
  if (steps === 0) return "never"
  if (eventsAgo > LONG_AGO) return "away"
  if (steps === 1) return eventsAgo <= 1 ? "first-timer" : missed >= MISSED_BEFORE_CARE ? "missing" : "unsure"
  if (missed >= MISSED_BEFORE_CARE) return "missing"
  return missed + unsure >= MISSED_BEFORE_CARE ? "unsure" : "steady"
}

export interface UpcomingBirthday<T> {
  person: T
  day: string
  inDays: number
  /** The age they reach, or null when the year on file can't be right. */
  turning: number | null
}

/** Birthdays from today through `until`, soonest first. */
export function upcomingBirthdays<T extends { birthdate: string | null }>(
  people: T[],
  until: string,
  today: string = manilaDay(),
): UpcomingBirthday<T>[] {
  const upcoming: UpcomingBirthday<T>[] = []
  for (const person of people) {
    if (!person.birthdate) continue
    const day = nextBirthday(person.birthdate, today)
    if (!day || day > until) continue
    // By year, so someone born on 29 February and greeted on the 28th still reads right.
    const turning = Number(day.slice(0, 4)) - Number(person.birthdate.slice(0, 4))
    upcoming.push({ person, day, inDays: daysBetween(today, day), turning: turning > 0 && turning <= 120 ? turning : null })
  }
  return upcoming.sort((a, b) => a.inDays - b.inDays)
}

/** The ministry's age brackets: Youth 12–22, Young Adults 23 and up. */
export type AgeGroup = "youth" | "ya" | "kids"

export function ageGroup(birthdate: string | null | undefined, on: string = manilaDay()): AgeGroup | null {
  const age = ageOn(birthdate, on)
  if (age === null) return null
  if (age < 12) return "kids"
  return age <= 22 ? "youth" : "ya"
}

/**
 * Treat as a minor unless we know otherwise. With no birthday on file the safe
 * answer is yes: the cost is messaging a parent instead of a 25-year-old.
 */
export function treatAsMinor(birthdate: string | null | undefined, on: string = manilaDay()): boolean {
  const age = ageOn(birthdate, on)
  return age === null || age < 18
}

/** The four seminars, in the order the ministry lists them. Not a sequence anyone is held to. */
export const SEMINARS = [
  { key: "completed_reach", label: "REACH" },
  { key: "completed_fresh_start", label: "Fresh Start" },
  { key: "completed_freedom_day", label: "Freedom Day" },
  { key: "completed_grand_day", label: "Grand Day" },
] as const

export type SeminarKey = (typeof SEMINARS)[number]["key"]
export type MilestoneKey = SeminarKey | "baptized_in_water"
