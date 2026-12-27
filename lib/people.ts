import type { SupabaseClient } from "@supabase/supabase-js"
import type { CarePerson, FollowUpAction, PersonBrief, Talked } from "@/lib/api-types"
import { fetchAll } from "@/lib/fetch-all"
import { isSettled, ME, talkSaysMore } from "@/lib/follow-ups"
import { ageGroup, treatAsMinor } from "@/lib/insights"
import { addDays, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { nextFellowship } from "@/lib/next-fellowship"
import { signPhotos } from "@/lib/photos"
import type { PersonRow, Roster } from "@/lib/roster"

/** Turn rows into what a list shows, with photos signed in one round trip. */
export async function briefs(
  supabase: SupabaseClient,
  people: PersonRow[],
  today: string = manilaDay(),
): Promise<Map<string, PersonBrief>> {
  const signed = await signPhotos(supabase, people.map((person) => person.photo_url))
  return new Map(
    people.map((person) => [
      person.id,
      {
        memberId: person.id,
        firstName: person.first_name,
        lastName: person.last_name,
        nickname: person.nickname,
        photoUrl: person.photo_url ? (signed.get(person.photo_url) ?? null) : null,
        group: ageGroup(person.birthdate, today),
        core: person.is_youth_ya_core,
      },
    ]),
  )
}

export interface FollowUpRow {
  id: string
  member_id: string
  leader_id: string | null
  leader_name: string
  action: FollowUpAction
  created_at: string
}

/** Every follow-up, newest first. `enabled: false` until its table exists. */
export async function loadFollowUps(supabase: SupabaseClient): Promise<{ enabled: boolean; rows: FollowUpRow[] }> {
  try {
    const rows = await fetchAll<FollowUpRow>((from, to) =>
      supabase
        .from("follow_ups")
        .select("id, member_id, leader_id, leader_name, action, created_at")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to)
        .returns<FollowUpRow[]>(),
    )
    return { enabled: true, rows }
  } catch (error) {
    if (isMissing(error as { code?: string })) return { enabled: false, rows: [] }
    throw error
  }
}

export interface CareList {
  firstTimers: CarePerson[]
  missing: CarePerson[]
  unsure: CarePerson[]
}

/**
 * Who to reach out to. Core leaders are left out: they see each other weekly.
 *
 * Only follow-ups made since someone was last here count. If they were messaged
 * in September, came back, and then went quiet again, they start fresh.
 *
 * Someone taken off the list goes the next day. Until then every leader sees who
 * did it, and a wrong tap can still be put right.
 */
export async function careList(
  supabase: SupabaseClient,
  roster: Roster,
  followUps: FollowUpRow[],
  /** When somebody last talked with whoever has this id, and who it was. From every page, so two leaders don't send the same hello. */
  lastTalk: (memberId: string) => Talked | null,
  /** The leader asking. */
  leaderId: string,
): Promise<CareList> {
  const { timeline, today } = roster
  const latestOf = new Map<string, FollowUpRow>()
  for (const row of followUps) if (!latestOf.has(row.member_id)) latestOf.set(row.member_id, row)

  const nameOf = (id: string | null, name: string | undefined) => (id === leaderId ? ME : (name ?? "A leader"))
  const chosen: { person: PersonRow; kind: "first-timer" | "missing" | "unsure"; latest: CarePerson["latest"] }[] = []
  for (const person of roster.people) {
    if (person.is_youth_ya_core || person.is_admin) continue
    const kind = timeline.care(person.id)
    if (kind !== "first-timer" && kind !== "missing" && kind !== "unsure") continue

    const { last } = timeline.progress(person.id)
    const tap = latestOf.get(person.id)
    const since = (day: string) => last !== null && day >= last.event_date
    const tapped = tap && since(manilaDay(tap.created_at)) ? tap : null
    if (tapped && isSettled({ latest: tapped }) && manilaDay(tapped.created_at) < today) continue
    const talk = lastTalk(person.id)
    const latest =
      talk && since(talk.day) && talkSaysMore(talk.day, tapped && { action: tapped.action, day: manilaDay(tapped.created_at) })
        ? // The hour isn't kept, and noon is on the same day everywhere.
          { action: talk.how === "met" ? "talked" : talk.how, by: nameOf(talk.by, roster.personById.get(talk.by ?? "")?.first_name), at: `${talk.day}T04:00:00Z` } as const
        : tapped && { action: tapped.action, by: nameOf(tapped.leader_id, tapped.leader_name), at: tapped.created_at }
    chosen.push({ person, kind, latest })
  }

  const [brief, invitedBy] = await Promise.all([
    briefs(supabase, chosen.map(({ person }) => person), today),
    loadInvitedBy(supabase, chosen.map(({ person }) => person.id)),
  ])

  const toCarePerson = ({ person, kind, latest }: (typeof chosen)[number]): CarePerson => {
    const { steps, last } = timeline.progress(person.id)
    return {
      ...brief.get(person.id)!,
      minor: treatAsMinor(person.birthdate, today),
      kind,
      steps,
      last: last ? { eventId: last.id, name: last.name, day: last.event_date } : null,
      invitedBy: invitedBy.get(person.id) ?? null,
      latest,
    }
  }

  // Most recently seen first: they are the easiest to reach, and the likeliest to come back.
  const byRecency = (a: CarePerson, b: CarePerson) =>
    (b.last?.day ?? "").localeCompare(a.last?.day ?? "") || a.firstName.localeCompare(b.firstName)
  const of = (kind: string) => chosen.filter((entry) => entry.kind === kind).map(toCarePerson).sort(byRecency)
  return { firstTimers: of("first-timer"), missing: of("missing"), unsure: of("unsure") }
}

async function loadInvitedBy(supabase: SupabaseClient, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map()
  const { data, error } = await supabase
    .from("members")
    .select("id, invited_by")
    .in("id", ids.slice(0, 200))
    .not("invited_by", "is", null)
  if (error) {
    if (!isMissing(error)) console.error("invited_by read error:", error.message)
    return new Map()
  }
  return new Map((data ?? []).map((row) => [row.id as string, row.invited_by as string]))
}

/**
 * Greet people at the next fellowship: birthdays from now until then. With
 * events a month apart, a "this week" list would miss the one day everyone is
 * in the same room.
 */
export function birthdayWindow({ events, today }: Roster): { until: string; untilEvent: string | null } {
  const next = nextFellowship(events, { after: today })
  if (!next || next.day > addDays(today, 60)) return { until: addDays(today, 30), untilEvent: null }
  return { until: next.day, untilEvent: next.name }
}
