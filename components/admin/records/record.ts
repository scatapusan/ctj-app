import type { ConsoleEvent } from "@/lib/api-types"
import { clockTime, manilaDay, shortDay } from "@/lib/manila"
import { categoryLabel, type AttendanceStatus, type RetreatCategory, type RetreatSelection } from "@/lib/types"

/** One row of GET /api/admin/attendance. */
export interface AttendanceRecord {
  id: string
  member_name: string
  nickname: string | null
  email: string
  /** When the row was made: the sign-up for a retreat, the arrival at anything else. */
  checked_in_at: string
  status: AttendanceStatus
  attended_at: string | null
  category: RetreatCategory | null
  is_core: boolean
  has_baby_photo: boolean
}

/** GET /api/admin/attendance/[id]: one person's own answers. */
export interface FullRecord {
  id: string
  memberId: string
  eventId: string
  eventName: string | null
  eventDate: string | null
  name: string
  firstName: string | null
  nickname: string | null
  birthdate: string | null
  /** On the day of the event. */
  age: number | null
  address: string | null
  contactNumber: string | null
  category: RetreatCategory | null
  isCore: boolean
  status: AttendanceStatus
  registeredAt: string | null
  attendedAt: string | null
  guardianName: string | null
  guardianContact: string | null
  hasBabyPhoto: boolean
  babyPhotoUrl: string | null
}

export const CATEGORIES: { value: RetreatSelection; label: string }[] = [
  { value: "youth", label: "Youth" },
  { value: "ya", label: "YA" },
  { value: "core", label: "Core" },
]

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

interface Times {
  status: AttendanceStatus
  madeAt: string | null
  attendedAt: string | null
}

export const timesOf = (record: AttendanceRecord): Times => ({
  status: record.status,
  madeAt: record.checked_in_at,
  attendedAt: record.attended_at,
})

/*
 * Signing up and arriving are two different moments, and the row's first
 * timestamp is one or the other depending on the event. The old list printed it
 * under "Checked in" for everyone, so a parent asking when their child got to
 * the retreat was told a time two weeks before it.
 */

/** When they signed up. Null at an ordinary event, where people just turn up. */
export function signedUpAt({ status, madeAt }: Times, mode: ConsoleEvent["mode"]): string | null {
  return mode === "retreat" || status === "registered" ? madeAt : null
}

/** When they arrived. Null if they haven't, or if nobody wrote down when. */
export function arrivedAt({ status, madeAt, attendedAt }: Times, mode: ConsoleEvent["mode"]): string | null {
  if (status !== "attended") return null
  return attendedAt ?? (mode === "checkin" ? madeAt : null)
}

/** '8:05 AM' on the day of the event, 'Aug 31, 8:05 AM' on any other. */
export function arrivalLabel(moment: string, eventDay: string): string {
  const day = manilaDay(moment)
  return day === eventDay ? clockTime(moment) : `${shortDay(day)}, ${clockTime(moment)}`
}

export const signUpLabel = (moment: string) => shortDay(manilaDay(moment))

export type Show = "all" | "came" | "waiting" | RetreatSelection

export function matches(record: AttendanceRecord, show: Show): boolean {
  switch (show) {
    case "all":
      return true
    case "came":
      return record.status === "attended"
    case "waiting":
      return record.status !== "attended"
    case "core":
      return record.is_core
    default:
      return !record.is_core && record.category === show
  }
}

/** The ways of narrowing the list that make sense for this event. None at all when everyone would match. */
export function filtersFor(records: AttendanceRecord[], event: ConsoleEvent): { value: Show; label: string; count: number }[] {
  const count = (show: Show) => records.filter((record) => matches(record, show)).length
  const waiting = count("waiting")
  const values: { value: Show; label: string }[] = [{ value: "all", label: "Everyone" }]
  if (waiting > 0 && count("came") > 0) {
    values.push({ value: "came", label: "Came" }, { value: "waiting", label: event.phase === "past" ? "Not marked" : "Not here yet" })
  }
  if (event.mode === "retreat") values.push(...CATEGORIES)
  return values.length === 1 ? [] : values.map((option) => ({ ...option, count: count(option.value) }))
}

/** '22 Youth, 12 YA, 5 Core' */
function byCategory(records: AttendanceRecord[]): string {
  const parts = CATEGORIES.map(({ value, label }) => [records.filter((record) => matches(record, value)).length, label] as const)
  const none = records.filter((record) => !categoryLabel(record.category, record.is_core)).length
  return [...parts, [none, "with no category"] as const]
    .filter(([n]) => n > 0)
    // Held together, so a narrow phone doesn't leave "2" on one line and "Core" on the next.
    .map(([n, label]) => `${n}\u00a0${label}`)
    .join(", ")
}

/** How it went, in a sentence, and who they were. */
export function summaryOf(records: AttendanceRecord[], event: ConsoleEvent): { line: string; detail: string | null } {
  const came = records.filter((record) => record.status === "attended")
  const waiting = records.length - came.length
  const retreat = event.mode === "retreat"
  const over = event.phase === "past"
  const detail = retreat ? byCategory(came.length > 0 ? came : records) : null
  if (came.length === 0) {
    const everyone = plural(records.length, "person", "people")
    if (!retreat) return { line: `${everyone} said they're coming.`, detail }
    return { line: `${everyone} signed up${over ? ", and nobody was marked as here" : ""}.`, detail }
  }
  const rest =
    waiting === 0
      ? ""
      : !retreat
        ? `, ${waiting} more said they're coming`
        : over
          ? `, ${waiting} signed up and ${waiting === 1 ? "wasn't" : "weren't"} marked`
          : `, ${waiting} signed up and ${waiting === 1 ? "isn't" : "aren't"} here yet`
  return { line: `${came.length} ${over ? "came" : "here"}${rest}.`, detail: detail && waiting > 0 ? `Of those who came: ${detail}` : detail }
}
