import type { SupabaseClient } from "@supabase/supabase-js"
import type { DiscipleLink, Lifeline, LifelineRole, LifelineWithMeetings, Met } from "@/lib/api-types"
import { findPassage } from "@/lib/bible/text"
import { LATEST, leads } from "@/lib/discipling-rules"
import { fetchAll } from "@/lib/fetch-all"
import { addDays, isDay, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { isUuid, onlyUuids } from "@/lib/validate"

/**
 * Who walks with whom, the Lifelines, and when people met. Server only.
 *
 * That they met, on which day and what they read. There is nowhere to write
 * what was said, or anything about a person.
 */
export interface Discipling {
  /** False until the discipleship and Bible study update is applied. */
  enabled: boolean
  links: DiscipleLink[]
  /** Open ones first, by name. */
  lifelines: Lifeline[]
  /** Newest first. */
  met: Met[]
}

interface MeetupRow {
  id: string
  lifeline_id: string | null
  led_by: string | null
  met_on: string
  study_id: string | null
  passage: string | null
  created_by: string | null
  created_at: string
}

/** Everything, in one go. At this size that's quicker than asking piece by piece. */
export async function loadDiscipling(supabase: SupabaseClient): Promise<Discipling> {
  const read = <T>(table: string, columns: string, unique: string[]) =>
    fetchAll<T>((from, to) => {
      const rows = unique.reduce((query, column) => query.order(column), supabase.from(table).select(columns))
      return rows.range(from, to).returns<T[]>()
    })
  try {
    const [links, lifelines, people, meetups, there] = await Promise.all([
      read<{ discipler_id: string; disciple_id: string; kind: DiscipleLink["kind"] }>("disciples", "id, discipler_id, disciple_id, kind", ["id"]),
      read<{
        id: string
        name: string
        day: number | null
        start_time: string | null
        place: string | null
        study_id: string | null
        is_active: boolean
      }>("lifelines", "id, name, day, start_time, place, study_id, is_active", ["id"]),
      read<{ lifeline_id: string; member_id: string; role: LifelineRole }>("lifeline_people", "lifeline_id, member_id, role", ["lifeline_id", "member_id"]),
      read<MeetupRow>("meetups", "id, lifeline_id, led_by, met_on, study_id, passage, created_by, created_at", ["id"]),
      read<{ meetup_id: string; member_id: string }>("meetup_people", "meetup_id, member_id", ["meetup_id", "member_id"]),
    ])

    const inLifeline = new Map<string, Lifeline["people"]>()
    for (const { lifeline_id, member_id, role } of people) {
      inLifeline.set(lifeline_id, [...(inLifeline.get(lifeline_id) ?? []), { memberId: member_id, role }])
    }
    const atMeetup = new Map<string, string[]>()
    for (const { meetup_id, member_id } of there) atMeetup.set(meetup_id, [...(atMeetup.get(meetup_id) ?? []), member_id])

    return {
      enabled: true,
      links: links.map((link) => ({ disciplerId: link.discipler_id, discipleId: link.disciple_id, kind: link.kind })),
      lifelines: lifelines
        .map((row) => ({
          id: row.id,
          name: row.name,
          day: row.day,
          startTime: row.start_time,
          place: row.place,
          studyId: row.study_id,
          active: row.is_active,
          people: inLifeline.get(row.id) ?? [],
        }))
        .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
      met: meetups
        .sort((a, b) => b.met_on.localeCompare(a.met_on) || b.created_at.localeCompare(a.created_at))
        .map((row) => ({
          id: row.id,
          day: row.met_on.slice(0, 10),
          lifelineId: row.lifeline_id,
          ledBy: row.led_by,
          recordedBy: row.created_by,
          studyId: row.study_id,
          passage: row.passage,
          people: atMeetup.get(row.id) ?? [],
        })),
    }
  } catch (error) {
    if (isMissing(error as { code?: string })) return { enabled: false, links: [], lifelines: [], met: [] }
    throw error
  }
}

/** The last time anyone met with each person. `met` is newest first. */
export function lastMetOf(met: Met[]): Map<string, Met> {
  const last = new Map<string, Met>()
  for (const one of met) for (const person of one.people) if (!last.has(person)) last.set(person, one)
  return last
}

/** The lessons each person has been through, the latest first. */
export function coveredBy(met: Met[]): Map<string, string[]> {
  const covered = new Map<string, string[]>()
  for (const { studyId, people } of met) {
    if (!studyId) continue
    for (const person of people) {
      const known = covered.get(person) ?? []
      if (!known.includes(studyId)) covered.set(person, [...known, studyId])
    }
  }
  return covered
}

/**
 * With when it met, as the leaders' screens get it each time they open: the
 * latest times with who was there, and of the ones before only what they read. The
 * rest is there to ask for.
 */
export function withItsMeetings(lifeline: Lifeline, met: Met[]): LifelineWithMeetings {
  const all = met.filter((one) => one.lifelineId === lifeline.id)
  const read: LifelineWithMeetings["read"] = {}
  // Newest first, so the first time a lesson turns up is the last time they read it.
  for (const { studyId, day } of all) if (studyId) read[studyId] ??= day
  return { ...lifeline, met: all.slice(0, LATEST), earlier: all.length > LATEST, read }
}

// ---- Recording a meeting -----------------------------------------------------------

export interface Meeting {
  /** Made by the form when it opens, so sending it twice is one meeting. */
  id: string
  day: string
  people: string[]
  lifelineId: string | null
  studyId: string | null
  passage: string | null
  /** When it's a change: how it was on their phone when they began. */
  was: Pick<Met, "day" | "people" | "studyId" | "passage"> | null
}

/** Check what a leader or a discipler sent. */
export async function readMeeting(
  body: Record<string, unknown>,
  today: string = manilaDay(),
): Promise<{ meeting: Meeting; problem: null } | { meeting: null; problem: string }> {
  const fail = (problem: string) => ({ meeting: null, problem })
  const { id, day, people, lifelineId = null, studyId = null } = body
  const was = body.was ? ({ ...(body.was as Met), people: onlyUuids((body.was as Met).people) } satisfies Meeting["was"]) : null
  if (!isUuid(id) || (lifelineId !== null && !isUuid(lifelineId)) || (studyId !== null && !isUuid(studyId))) return fail("Couldn't save that. Please try again.")
  if (!isDay(day)) return fail("Pick the day you met.")
  if (day > today) return fail("That day hasn't come yet. Pick the day you met.")
  if (day < addDays(today, -366) && day !== was?.day) return fail("That's more than a year ago. Pick a later day.")
  const there = [...new Set(Array.isArray(people) ? people : [])]
  if (there.length === 0) return fail("Choose who was there.")
  if (there.length > 200 || !there.every(isUuid)) return fail("Couldn't save that. Please try again.")
  const typed = typeof body.passage === "string" ? body.passage.trim() : ""
  const passage = typed && typed.length <= 160 ? await findPassage(typed) : null
  if (typed && !passage) return fail("We couldn't find that passage. Type it like this: John 15:1-8.")
  return { meeting: { id, day, people: there as string[], lifelineId, studyId, passage, was }, problem: null }
}

/**
 * What to save when someone changes a meeting that's on file. Whoever leads a
 * Lifeline and whoever helps may be putting the same evening right, each on their
 * own phone. So only what this one changed goes on top of what's there by now: the
 * whole of it would undo what the other one has just done.
 */
export function onTopOf(onFile: Met, meeting: Meeting): Meeting {
  const { was } = meeting
  if (!was) return meeting
  const added = meeting.people.filter((one) => !was.people.includes(one))
  const still = onFile.people.filter((one) => meeting.people.includes(one) || !was.people.includes(one))
  const people = [...new Set([...still, ...added])]
  const { studyId, passage } = meeting.studyId === was.studyId && meeting.passage === was.passage ? onFile : meeting
  return { ...meeting, day: meeting.day === was.day ? onFile.day : meeting.day, people: people.length > 0 ? people : meeting.people, studyId, passage }
}

/**
 * `null` when it's saved, or what to tell the person and the status to send it
 * with. `taken`: that evening is on file already, as another meeting.
 */
export async function saveMeeting(
  supabase: SupabaseClient,
  { id, day, people, lifelineId, studyId, passage }: Meeting,
  { ledBy, by }: { ledBy: string | null; by: string },
): Promise<{ error: string; status: number; taken?: true } | null> {
  const { error } = await supabase.rpc("save_meetup", {
    p_id: id,
    p_met_on: day,
    p_people: people,
    p_led_by: ledBy,
    p_lifeline_id: lifelineId,
    p_study_id: studyId,
    p_passage: passage,
    p_by: by,
  })
  if (!error) return null
  if (isMissing(error)) return { error: NEEDS_UPDATE, status: 409 }
  // Whoever leads and whoever helps may both be typing it in on the way home. It was one evening.
  if (error.code === "23505") return { error: ALREADY_RECORDED, status: 409, taken: true }
  // Someone, or the Lifeline, was deleted while the form was open.
  if (error.code === "23503") return { error: "Something on this form is no longer on file. Close it and open it again.", status: 409 }
  console.error("meeting save error:", error.message)
  return { error: "Couldn't save that. Please try again.", status: 500 }
}

/** What's on file for that evening. */
export async function eveningOnFile(supabase: SupabaseClient, { lifelineId, day }: Pick<Meeting, "lifelineId" | "day">): Promise<Met | null> {
  const { met } = await loadDiscipling(supabase)
  return met.find((one) => one.lifelineId === lifelineId && one.day === day) ?? null
}

export const NEEDS_UPDATE = "This needs the database update first. Ask an admin."
export const ALREADY_RECORDED = "Someone already recorded that day for this Lifeline. Pick another day, or ask whoever leads it to change it."

/** Who a Lifeline meeting was led by: whoever is recording it, if they lead it, or else its leader. */
export function ledByFor(lifeline: Pick<Lifeline, "people">, recorder: string): string | null {
  const leading = lifeline.people.filter(({ role }) => leads(role)).sort((a, b) => Number(b.role === "leader") - Number(a.role === "leader"))
  return (leading.find(({ memberId }) => memberId === recorder) ?? leading[0])?.memberId ?? null
}
