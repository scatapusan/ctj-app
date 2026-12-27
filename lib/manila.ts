/**
 * Dates and times, in the ministry's own time zone.
 *
 * The server runs in UTC, eight hours behind Marikina. Until this file existed,
 * "today" on the server flipped at 8 a.m. Manila time, so a morning event
 * counted under the previous day, and times written to the Google Sheet were
 * eight hours early. Anything that asks "what day is it?" or shows a clock time
 * goes through here.
 *
 * Two kinds of value, never mixed:
 *   - a DAY is a plain 'yyyy-mm-dd' string (events.event_date, birthdates);
 *   - a MOMENT is an ISO timestamp (checked_in_at, attended_at).
 */

export const MANILA = "Asia/Manila"

const DAY_MS = 24 * 60 * 60 * 1000

const YMD = /^(\d{4})-(\d{2})-(\d{2})/

/** The calendar day in Manila at a given moment, as 'yyyy-mm-dd'. */
export function manilaDay(at: Date | string | number = new Date()): string {
  const date = at instanceof Date ? at : new Date(at)
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: MANILA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ""
  return `${get("year")}-${get("month")}-${get("day")}`
}

/** Read a day as UTC midnight, which makes day arithmetic exact. Null if it isn't one. */
/** What day it is, for a page that's been open since `day`. A phone's clock can be behind, so the later one counts. */
export function dayNow(day: string): string {
  const now = manilaDay()
  return now > day ? now : day
}

export function parseDay(day: string | null | undefined): Date | null {
  const match = day?.match(YMD)
  if (!match) return null
  const [, y, m, d] = match.map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  // Reject '2026-02-31', which Date.UTC would quietly roll into March.
  return date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date : null
}

export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && parseDay(value) !== null
}

export function addDays(day: string, amount: number): string {
  const date = parseDay(day)
  if (!date) return day
  return new Date(date.getTime() + amount * DAY_MS).toISOString().slice(0, 10)
}

/** Whole days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const a = parseDay(from)
  const b = parseDay(to)
  if (!a || !b) return NaN
  return Math.round((b.getTime() - a.getTime()) / DAY_MS)
}

/** The moment a Manila day begins, for querying timestamps by day. */
export function manilaDayStart(day: string): Date {
  return new Date(`${day.slice(0, 10)}T00:00:00+08:00`)
}

/**
 * When to say someone arrived, for a mark made now. On the day of the event
 * that is this moment. For an event that has passed, it is that event's start
 * (or noon): a no-show corrected in December didn't arrive in December.
 */
export function arrivalStamp(eventDay: string, startTime?: string | null, now: Date = new Date()): string {
  const day = eventDay.slice(0, 10)
  if (daysBetween(day, manilaDay(now)) <= 1) return now.toISOString()
  const time = startTime?.match(/^\d{2}:\d{2}/)?.[0] ?? "12:00"
  return new Date(`${day}T${time}:00+08:00`).toISOString()
}

/** Two clocks are never quite together. */
const AHEAD_MS = 5_000

/**
 * When a leader tapped. A tap can wait on the phone for signal, even until the
 * next morning. Only believed if it isn't from the future, and is from the last
 * half day or since the day of the event: a phone's clock can be wrong.
 *
 * What's believed is kept to the millisecond. If the answer gets lost, that time
 * is how the phone knows its own tap from another leader's.
 */
export function tappedAt(sent: unknown, eventDay: string, now: Date = new Date()): Date {
  const tapped = typeof sent === "string" ? new Date(sent) : now
  const earliest = Math.min(now.getTime() - DAY_MS / 2, manilaDayStart(eventDay).getTime())
  return tapped.getTime() > earliest && tapped.getTime() < now.getTime() + AHEAD_MS ? tapped : now
}

function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  const date = parseDay(day)
  if (!date) return day
  return new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(date)
}

/** 'Nov 22' — with the year only when it isn't this one. */
export function shortDay(day: string, today: string = manilaDay()): string {
  const sameYear = day.slice(0, 4) === today.slice(0, 4)
  return formatDay(day, { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) })
}

/** 'November 22, 2026' */
export function longDay(day: string): string {
  return formatDay(day, { month: "long", day: "numeric", year: "numeric" })
}

/** 'Nov 22, 2026' */
export function fullDay(day: string): string {
  return formatDay(day, { month: "short", day: "numeric", year: "numeric" })
}

/** 'Sunday', or 'Sun'. */
export function weekday(day: string, length: "long" | "short" = "long"): string {
  return formatDay(day, { weekday: length })
}

/** 'January', or 'Jan'. */
export function monthName(day: string, length: "long" | "short" = "long"): string {
  return formatDay(day, { month: length })
}

/** 'Today', 'Tomorrow', 'in 5 days', '3 weeks ago'. */
export function relativeDay(day: string, today: string = manilaDay()): string {
  const diff = daysBetween(today, day)
  if (Number.isNaN(diff)) return ""
  if (diff === 0) return "Today"
  if (diff === 1) return "Tomorrow"
  if (diff === -1) return "Yesterday"
  const days = Math.abs(diff)
  const amount =
    days < 14 ? `${days} days` : days < 60 ? `${Math.round(days / 7)} weeks` : `${Math.round(days / 30)} months`
  return diff > 0 ? `in ${amount}` : `${amount} ago`
}

/** The same, to stand on its own line: 'In 5 days'. */
export const howFar = (day: string, today?: string) => relativeDay(day, today).replace(/^in/, "In")

/** '3:42 PM', Manila time. */
export function clockTime(moment: string | Date): string {
  const date = moment instanceof Date ? moment : new Date(moment)
  if (isNaN(date.getTime())) return ""
  return new Intl.DateTimeFormat("en-US", { timeZone: MANILA, hour: "numeric", minute: "2-digit" }).format(date)
}

/** '15:42', Manila time, to compare with an event's start time as stored. */
export function manilaClock(moment: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: MANILA, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(moment)
}

/** 'Nov 22, 3:42 PM', Manila time. */
export function momentLabel(moment: string | Date): string {
  const date = moment instanceof Date ? moment : new Date(moment)
  if (isNaN(date.getTime())) return ""
  return `${shortDay(manilaDay(date))}, ${clockTime(date)}`
}

/** An event's start time as stored ('15:00' or '15:00:00') as '3:00 PM'. */
export function startTimeLabel(time: string | null | undefined): string {
  const match = time?.match(/^(\d{1,2}):(\d{2})/)
  if (!match) return ""
  const hour = Number(match[1])
  return `${hour % 12 || 12}:${match[2]} ${hour < 12 ? "AM" : "PM"}`
}

/** Whole years on a given day. Null for a missing, invalid or future birthdate. */
export function ageOn(birthdate: string | null | undefined, on: string = manilaDay()): number | null {
  const born = parseDay(birthdate)
  const when = parseDay(on)
  if (!born || !when) return null
  let age = when.getUTCFullYear() - born.getUTCFullYear()
  const months = when.getUTCMonth() - born.getUTCMonth()
  if (months < 0 || (months === 0 && when.getUTCDate() < born.getUTCDate())) age--
  return age < 0 || age > 120 ? null : age
}

/**
 * The next time a birthday comes around, today included. Someone born on
 * 29 February is greeted on 28 February in ordinary years.
 */
export function nextBirthday(birthdate: string, today: string = manilaDay()): string | null {
  const born = parseDay(birthdate)
  const now = parseDay(today)
  if (!born || !now) return null
  for (const year of [now.getUTCFullYear(), now.getUTCFullYear() + 1]) {
    const month = born.getUTCMonth()
    const lastOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const date = new Date(Date.UTC(year, month, Math.min(born.getUTCDate(), lastOfMonth)))
    const day = date.toISOString().slice(0, 10)
    if (day >= today) return day
  }
  return null
}

/** The last Sunday of a month — when fellowships usually fall. */
export function lastSundayOfMonth(year: number, monthIndex: number): string {
  const last = new Date(Date.UTC(year, monthIndex + 1, 0))
  last.setUTCDate(last.getUTCDate() - last.getUTCDay())
  return last.toISOString().slice(0, 10)
}
