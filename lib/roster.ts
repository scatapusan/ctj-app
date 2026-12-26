import type { SupabaseClient } from "@supabase/supabase-js"
import { fetchAll } from "@/lib/fetch-all"
import { buildTimeline, type InsightAttendance, type InsightEvent, type Timeline } from "@/lib/insights"
import { addDays, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { MEMBER_SUMMARY_COLUMNS } from "@/lib/supabase"

/** What a list of people needs. No address, no phone number, no email. */
export interface PersonRow {
  id: string
  first_name: string
  last_name: string
  nickname: string | null
  birthdate: string | null
  photo_url: string | null
  is_admin: boolean
  is_youth_ya_core: boolean
  is_guest: boolean | null
  created_at: string
}

export interface EventRow extends InsightEvent {
  description: string | null
  is_active: boolean
  registration_mode: string
  start_time: string | null
  location: string | null
  headcount: number | null
  door_closed_at: string | null
  door_closed_by: string | null
  study_id: string | null
  passage: string | null
  created_at: string
}

export interface AttendanceRow extends InsightAttendance {
  id: string
  checked_in_at: string
  attended_at: string | null
}

export interface Roster {
  today: string
  people: PersonRow[]
  personById: Map<string, PersonRow>
  events: EventRow[]
  eventById: Map<string, EventRow>
  attendance: AttendanceRow[]
  timeline: Timeline
}

export const fullName = (person: Pick<PersonRow, "first_name" | "last_name">) =>
  `${person.first_name} ${person.last_name}`.trim()

/** Fill in columns that a newer migration adds, so callers never see undefined. */
export function toEventRow(row: Record<string, unknown>): EventRow {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    event_date: String(row.event_date).slice(0, 10),
    is_active: row.is_active !== false,
    registration_mode: row.registration_mode === "retreat" ? "retreat" : "checkin",
    start_time: (row.start_time as string | null) ?? null,
    location: (row.location as string | null) ?? null,
    headcount: typeof row.headcount === "number" ? row.headcount : null,
    door_closed_at: (row.door_closed_at as string | null) ?? null,
    door_closed_by: (row.door_closed_by as string | null) ?? null,
    study_id: (row.study_id as string | null) ?? null,
    passage: (row.passage as string | null) ?? null,
    created_at: String(row.created_at),
  }
}

/** Newest first. Two on one day go by when they start, so the order is the same every time. */
export async function loadEvents(supabase: SupabaseClient): Promise<EventRow[]> {
  const { data, error } = await supabase.from("events").select("*").order("event_date", { ascending: false })
  if (error) throw new Error(error.message)
  return (data ?? [])
    .map(toEventRow)
    .sort(
      (a, b) =>
        b.event_date.localeCompare(a.event_date) ||
        (b.start_time ?? "").localeCompare(a.start_time ?? "") ||
        a.id.localeCompare(b.id),
    )
}

/** About as long as from one fellowship to the next. */
const LATELY_DAYS = 35

/** Who has met with their discipler or Lifeline lately. Nobody, until that update has run. */
async function loadMetLately(supabase: SupabaseClient, today: string): Promise<Set<string>> {
  const since = addDays(today, -LATELY_DAYS)
  const meetups = await fetchAll<{ id: string }>((from, to) =>
    supabase.from("meetups").select("id").gte("met_on", since).order("id").range(from, to),
  ).catch((error) => {
    if (isMissing(error)) return []
    throw error
  })
  // A few at a time: the ids go in the address, and an address can only be so long.
  const lately = new Set<string>()
  for (let i = 0; i < meetups.length; i += 100) {
    const ids = meetups.slice(i, i + 100).map((one) => one.id)
    const people = await fetchAll<{ member_id: string }>((from, to) =>
      supabase.from("meetup_people").select("member_id").in("meetup_id", ids).order("meetup_id").order("member_id").range(from, to),
    )
    for (const one of people) lately.add(one.member_id)
  }
  return lately
}

/**
 * Everyone, every event and who came: the whole ministry in a few queries. At
 * this size (hundreds of people, a few thousand check-ins a year) reading it
 * all is quicker than asking a dozen narrow questions, and every screen then
 * agrees on the numbers. Throws if any part fails: half a roster looks exactly
 * like people who stopped coming.
 */
export async function loadRoster(supabase: SupabaseClient, today: string = manilaDay()): Promise<Roster> {
  const [people, events, attendance, metLately] = await Promise.all([
    fetchAll<PersonRow>((from, to) =>
      supabase.from("members").select(MEMBER_SUMMARY_COLUMNS).order("id").range(from, to).returns<PersonRow[]>(),
    ),
    loadEvents(supabase),
    fetchAll<AttendanceRow>((from, to) =>
      supabase
        .from("attendance")
        .select("id,member_id,event_id,status,checked_in_at,attended_at")
        .order("id")
        .range(from, to)
        .returns<AttendanceRow[]>(),
    ),
    loadMetLately(supabase, today),
  ])
  const joinedOn = new Map(people.map((person) => [person.id, manilaDay(person.created_at)]))
  return {
    today,
    people,
    personById: new Map(people.map((person) => [person.id, person])),
    events,
    eventById: new Map(events.map((event) => [event.id, event])),
    attendance,
    timeline: buildTimeline(events, attendance, { today, joinedOn, metLately }),
  }
}
