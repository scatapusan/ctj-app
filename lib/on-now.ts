import { addDays, manilaClock, manilaDay } from "@/lib/manila"

/**
 * What's on, going by the clock. The front page, the code on the wall, and the
 * leaders' Home, door and big screen all ask here. Going by the day alone, people
 * at the watch night were put on the list of the New Year's service at ten past
 * midnight, and the morning's people on the evening's.
 *
 * Nobody writes down when an event ends. With a time on file it's on from an
 * hour before that, which for something at 12:30 AM is the evening before, until
 * six hours after, or until a leader closes its door. Without one, all we know is
 * the day, and that a night can run late.
 */
export interface Timed {
  day: string
  /** 'HH:MM' or 'HH:MM:SS'. */
  startTime: string | null
  mode: "checkin" | "retreat"
  /** A leader has counted the room and closed its door. */
  closed?: boolean
}

const HOUR_MS = 60 * 60_000
/** The first ones arrive about this long before it starts. */
const DOORS_MS = HOUR_MS
/** After this long the next one is likelier. */
const LASTS_MS = 6 * HOUR_MS
/** Until then it's still the night before, for one without a time. */
const NIGHT_ENDS = "05:00"

const startOf = ({ day, startTime }: Pick<Timed, "day" | "startTime">): number | null =>
  startTime ? Date.parse(`${day.slice(0, 10)}T${startTime.slice(0, 5)}:00+08:00`) : null

/**
 * From when on people are at the door. "Coming? Tell us here" was sent days ago,
 * and until then whoever taps it is still at home. Asked if they're here, they'd
 * say yes, and be on the list as having come. Null when nobody knows.
 */
export function doorsOpenAt(event: Pick<Timed, "day" | "startTime">): Date | null {
  const start = startOf(event)
  return start === null ? null : new Date(start - DOORS_MS)
}

export type Moment =
  /** People are arriving, or in the middle of it. */
  | "on"
  /** It's that day, or the night after it, and there's no time on file. */
  | "today"
  /** The doors open later today. */
  | "later"
  /** It began hours ago, or its door is closed. */
  | "done"
  | "past"
  | "ahead"

export function momentOf(event: Timed, now: Date = new Date()): Moment {
  const today = manilaDay(now)
  const day = event.day.slice(0, 10)
  if (event.closed && day <= today) return day === today ? "done" : "past"
  const start = startOf(event)
  if (start === null) {
    if (day === today || (day === addDays(today, -1) && manilaClock(now) < NIGHT_ENDS)) return "today"
    return day > today ? "ahead" : "past"
  }
  if (now.getTime() < start - DOORS_MS) return manilaDay(start - DOORS_MS) === today ? "later" : "ahead"
  if (now.getTime() < start + LASTS_MS) return "on"
  return day === today ? "done" : "past"
}

/** A fellowship before a retreat: that one has a list of its own. Then by when they start. */
const inOrder = (first: "first to start" | "last to start") => (a: Timed, b: Timed) =>
  Number(a.mode === "retreat") - Number(b.mode === "retreat") || ((startOf(a) ?? 0) - (startOf(b) ?? 0)) * (first === "first to start" ? 1 : -1)

/**
 * Whoever is at church right now is at one of these, the likeliest first. When
 * it's more than one, they have to say which.
 */
export function onNow<T extends Timed>(events: T[], now: Date = new Date()): T[] {
  const at = (moment: Moment) => events.filter((event) => momentOf(event, now) === moment)
  const on = [...at("on").sort(inOrder("last to start")), ...at("today").sort((a, b) => b.day.localeCompare(a.day) || inOrder("first to start")(a, b))]
  if (on.length > 0) return on
  // Someone who sets up the chairs. Or, in the evening, who forgot to check in.
  const later = at("later").sort(inOrder("first to start"))
  return later.length > 0 ? later : at("done").sort(inOrder("last to start"))
}

/** With nothing on today: last night's, in the morning after. For a lock-in that ends at breakfast. */
export function lastNights<T extends Timed>(events: T[], now: Date = new Date()): T[] {
  if (manilaClock(now) >= "12:00") return []
  const yesterday = addDays(manilaDay(now), -1)
  return events.filter(({ day, startTime }) => day.slice(0, 10) === yesterday && (!startTime || startTime >= "17:00")).sort(inOrder("last to start"))
}

/** Whether anyone could still be on their way to it. */
export const isToCome = (event: Timed, now: Date = new Date()) => ["on", "today", "later"].includes(momentOf(event, now))

/** When any of this changes next, for a page that stays open. */
export function nextChange(events: Timed[], now: Date = new Date()): number | null {
  const changes = events.flatMap((event) => {
    const start = startOf(event)
    return start === null ? Date.parse(`${addDays(event.day, 1)}T${NIGHT_ENDS}:00+08:00`) : [start - DOORS_MS, start + LASTS_MS]
  })
  const ahead = changes.filter((at) => at > now.getTime())
  return ahead.length > 0 ? Math.min(...ahead) : null
}
