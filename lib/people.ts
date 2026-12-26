import type { SupabaseClient } from "@supabase/supabase-js"
import type { CarePerson, FollowUpAction, PersonBrief } from "@/lib/api-types"
import { isSettled, ME } from "@/lib/follow-ups"
import { ageGroup } from "@/lib/insights"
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
  member_id: string
  leader_id: string | null
  leader_name: string
  action: FollowUpAction
  created_at: string
}

/** Every follow-up, newest first. `enabled: false` until its table exists. */
export async function loadFollowUps(supabase: SupabaseClient): Promise<{ enabled: boolean; rows: FollowUpRow[] }> {
  const { data, error } = await supabase
    .from("follow_ups")
    .select("member_id, leader_id, leader_name, action, created_at")
    .order("created_at", { ascending: false })
    .limit(1000)
  if (isMissing(error)) return { enabled: false, rows: [] }
  if (error) throw new Error(error.message)
  return { enabled: true, rows: (data ?? []) as FollowUpRow[] }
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
  /** The leader asking. */
  leaderId: string,
): Promise<CareList> {
  const { timeline, today } = roster
  const latestOf = new Map<string, FollowUpRow>()
  for (const row of followUps) if (!latestOf.has(row.member_id)) latestOf.set(row.member_id, row)

  const chosen: { person: PersonRow; kind: "first-timer" | "missing" | "unsure"; latest: FollowUpRow | null }[] = []
  for (const person of roster.people) {
    if (person.is_youth_ya_core || person.is_admin) continue
    const kind = timeline.care(person.id)
    if (kind !== "first-timer" && kind !== "missing" && kind !== "unsure") continue

    const { last } = timeline.progress(person.id)
    const tap = latestOf.get(person.id)
    const latest = tap && last && manilaDay(tap.created_at) >= last.event_date ? tap : null
    if (latest && isSettled({ latest }) && manilaDay(latest.created_at) < today) continue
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
      kind,
      steps,
      last: last ? { eventId: last.id, name: last.name, day: last.event_date } : null,
      invitedBy: invitedBy.get(person.id) ?? null,
      latest: latest && { action: latest.action, by: latest.leader_id === leaderId ? ME : latest.leader_name, at: latest.created_at },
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
