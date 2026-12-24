import type { SupabaseClient } from "@supabase/supabase-js"
import type { CarePerson, FollowUpAction, PersonBrief } from "@/lib/api-types"
import { ageGroup, careKind } from "@/lib/insights"
import { addDays, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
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
  leader_name: string
  action: FollowUpAction
  created_at: string
}

/** Every follow-up, newest first. `enabled: false` until its table exists. */
export async function loadFollowUps(supabase: SupabaseClient): Promise<{ enabled: boolean; rows: FollowUpRow[] }> {
  const { data, error } = await supabase
    .from("follow_ups")
    .select("member_id, leader_name, action, created_at")
    .order("created_at", { ascending: false })
    .limit(1000)
  if (isMissing(error)) return { enabled: false, rows: [] }
  if (error) throw new Error(error.message)
  return { enabled: true, rows: (data ?? []) as FollowUpRow[] }
}

/** Taps that take someone off the list until they come again. */
const SETTLED = new Set<FollowUpAction>(["not_now", "moved"])
/** Taps that mean someone has been reached. */
export const REACHED = new Set<FollowUpAction>(["messaged", "replied", "coming"])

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
 */
export async function careList(
  supabase: SupabaseClient,
  roster: Roster,
  followUps: FollowUpRow[],
): Promise<CareList> {
  const { timeline, today } = roster
  const latestOf = new Map<string, FollowUpRow>()
  for (const row of followUps) if (!latestOf.has(row.member_id)) latestOf.set(row.member_id, row)

  // People at one of the last two events for the first time ever. Someone
  // brought over from the old app isn't new just because it's new to the app.
  const newFaces = new Set(timeline.held.slice(-2).flatMap((event) => timeline.firstTimers(event.id)))

  const chosen: { person: PersonRow; kind: "first-timer" | "missing" | "unsure" }[] = []
  for (const person of roster.people) {
    if (person.is_youth_ya_core || person.is_admin) continue
    const progress = timeline.progress(person.id)
    const kind = careKind(progress)
    if (kind !== "first-timer" && kind !== "missing" && kind !== "unsure") continue
    if (kind === "first-timer" && !newFaces.has(person.id)) continue

    const latest = latestOf.get(person.id)
    const settledSinceSeen =
      latest && SETTLED.has(latest.action) && progress.last && manilaDay(latest.created_at) >= progress.last.event_date
    if (settledSinceSeen) continue
    chosen.push({ person, kind })
  }

  const [brief, invitedBy] = await Promise.all([
    briefs(supabase, chosen.map(({ person }) => person), today),
    loadInvitedBy(supabase, chosen.map(({ person }) => person.id)),
  ])

  const toCarePerson = ({ person, kind }: (typeof chosen)[number]): CarePerson => {
    const progress = timeline.progress(person.id)
    const last = progress.last
    const latest = latestOf.get(person.id)
    const current = latest && last && manilaDay(latest.created_at) >= last.event_date ? latest : null
    return {
      ...brief.get(person.id)!,
      kind,
      steps: progress.steps,
      last: last ? { eventId: last.id, name: last.name, day: last.event_date } : null,
      invitedBy: invitedBy.get(person.id) ?? null,
      latest: current ? { action: current.action, by: current.leader_name, at: current.created_at } : null,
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

/** Still needs someone: nobody has reached them since they came onto the list. */
export function isWaiting(person: CarePerson): boolean {
  return !person.latest || !REACHED.has(person.latest.action)
}

/**
 * Greet people at the next fellowship: birthdays from now until then. With
 * events a month apart, a "this week" list would miss the one day everyone is
 * in the same room.
 */
export function birthdayWindow(roster: Roster): { until: string; untilEvent: string | null } {
  const next = roster.events
    .filter((event) => event.event_date > roster.today && event.is_active)
    .sort((a, b) => a.event_date.localeCompare(b.event_date))[0]
  const month = addDays(roster.today, 30)
  if (!next || next.event_date > addDays(roster.today, 60)) return { until: month, untilEvent: null }
  return { until: next.event_date, untilEvent: next.name }
}
