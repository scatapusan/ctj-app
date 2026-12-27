import type { SupabaseClient } from "@supabase/supabase-js"
import type { DisciplePerson, HowTalked, Talked } from "@/lib/api-types"
import type { Discipling } from "@/lib/discipling"
import { fetchAll } from "@/lib/fetch-all"
import { came } from "@/lib/insights"
import { wasStudy, weeksOf } from "@/lib/keeping-up"
import { addDays, isDay, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import type { FollowUpRow } from "@/lib/people"
import type { Roster } from "@/lib/roster"
import { isUuid } from "@/lib/validate"

/**
 * "We talked": the day a leader last talked with someone, called or wrote to them.
 * Only the day. What they said is theirs, so there's nowhere to write it. Server only.
 */

export interface TalkRow {
  id: string
  member_id: string
  leader_id: string | null
  talked_on: string
  how: HowTalked
}

/** Half a year. Whoever hasn't been talked with since then has waited long enough to say so. */
const KEPT_IN_SIGHT_DAYS = 182

export async function loadTalks(supabase: SupabaseClient, today: string): Promise<TalkRow[]> {
  return fetchAll<TalkRow>((from, to) =>
    supabase
      .from("talks")
      .select("id, member_id, leader_id, talked_on, how")
      .gte("talked_on", addDays(today, -KEPT_IN_SIGHT_DAYS))
      .order("talked_on", { ascending: false })
      .order("id")
      .range(from, to)
      .returns<TalkRow[]>(),
  ).catch((error) => {
    // Nobody, until that update has run.
    if (isMissing(error)) return []
    throw error
  })
}

/** Every one with this person, newest first. */
export async function talksWith(supabase: SupabaseClient, memberId: string): Promise<TalkRow[]> {
  const { data, error } = await supabase
    .from("talks")
    .select("id, member_id, leader_id, talked_on, how")
    .eq("member_id", memberId)
    .order("talked_on", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1000)
    .returns<TalkRow[]>()
  if (isMissing(error)) return []
  if (error) throw new Error(error.message)
  return data ?? []
}

/** Keeps one, under its id or under the one it has already. */
export async function saveTalk(
  supabase: SupabaseClient,
  leaderId: string,
  { id, personId, day, how }: NonNullable<ReturnType<typeof readTalk>>,
): Promise<{ id: string; error: { code?: string; message: string } | null }> {
  const row = { member_id: personId, leader_id: leaderId, talked_on: day, how }
  const { error } = await supabase.from("talks").insert({ id, ...row })
  if (error?.code !== "23505") return { id, error }
  const { data, error: failed } = await supabase.from("talks").select("id").match(row).maybeSingle<{ id: string }>()
  return { id: data?.id ?? id, error: failed }
}

const HOW: HowTalked[] = ["talked", "called", "messaged"]
/** The form goes back two months. But the last one can be older, and whoever removes it and taps Undo puts it back. */
const DAYS_BACK = 400

/**
 * { id, personId, day, how } from a phone. Null when it makes no sense. With
 * `now` it was today, whatever day the phone thinks it is: some are a day off,
 * and a page can be open since before midnight.
 */
export function readTalk(body: Record<string, unknown>, today: string): { id: string; personId: string; day: string; how: HowTalked } | null {
  const { id, personId, how, now } = body
  const day = now === true ? today : body.day
  if (!isUuid(id) || !isUuid(personId) || !isDay(day) || !HOW.includes(how as HowTalked)) return null
  if (day > today || day < addDays(today, -DAYS_BACK)) return null
  return { id, personId, day, how: how as HowTalked }
}

function gather<T>() {
  const of = new Map<string, T[]>()
  return {
    add: (memberId: string, one: T) => void (of.get(memberId)?.push(one) ?? of.set(memberId, [one])),
    of: (memberId: string) => of.get(memberId) ?? [],
  }
}
const latest = <T extends { day: string }>(all: T[]) => all.reduce<T | null>((last, one) => (last && last.day >= one.day ? last : one), null)

/**
 * For anyone's id: when a leader last talked with them, when they were last at a
 * Bible study, and what there was in the last twelve weeks. From everything that
 * says so: what leaders tap, "We met", follow-ups, Lifelines and the door.
 */
export function lastTimesOf(
  { today, attendance, eventById }: Pick<Roster, "today" | "attendance" | "eventById">,
  { lifelines, met }: Pick<Discipling, "lifelines" | "met">,
  talks: TalkRow[],
  followUps: Pick<FollowUpRow, "member_id" | "leader_id" | "action" | "created_at">[],
): (memberId: string) => Pick<DisciplePerson, "talked" | "study" | "weeks"> {
  const talked = gather<Talked>()
  const studied = gather<{ day: string; at: string }>()
  const cameOn = gather<string>()

  for (const { member_id, talked_on, how, leader_id } of talks) talked.add(member_id, { day: talked_on.slice(0, 10), how, by: leader_id })
  for (const { member_id, leader_id, action, created_at } of followUps) {
    if (action === "messaged" || action === "replied") talked.add(member_id, { day: manilaDay(created_at), how: "messaged", by: leader_id })
  }
  const nameOf = new Map(lifelines.map(({ id, name }) => [id, name]))
  for (const one of met) {
    for (const memberId of one.people) {
      if (!one.lifelineId && memberId !== one.ledBy) talked.add(memberId, { day: one.day, how: "met", by: one.ledBy })
      if (wasStudy(one)) studied.add(memberId, { day: one.day, at: one.lifelineId ? (nameOf.get(one.lifelineId) ?? "Lifeline") : "One on one" })
    }
  }
  for (const row of attendance) {
    const event = eventById.get(row.event_id)
    // Somebody was tapped in at the next one by mistake.
    if (!event || !came(row) || event.event_date > today) continue
    cameOn.add(row.member_id, event.event_date)
    if (event.study_id || event.passage) studied.add(row.member_id, { day: event.event_date, at: event.name })
  }

  const days = (all: { day: string }[]) => all.map(({ day }) => day)
  return (memberId) => ({
    talked: latest(talked.of(memberId)),
    study: latest(studied.of(memberId)),
    weeks: weeksOf(today, { talked: days(talked.of(memberId)), studied: days(studied.of(memberId)), came: cameOn.of(memberId) }),
  })
}
