import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import type { PersonListItem } from "@/lib/api-types"
import { pushMemberToSheets } from "@/lib/attend-sheets"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { fetchAll } from "@/lib/fetch-all"
import type { MilestoneKey } from "@/lib/insights"
import { isMissing } from "@/lib/migrated"
import { guestEmail, maybeSame } from "@/lib/new-person"
import { briefs } from "@/lib/people"
import { UNSET_PIN } from "@/lib/pin"
import { loadRoster } from "@/lib/roster"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isUuid } from "@/lib/validate"

type Milestones = Record<MilestoneKey, boolean>
type MilestoneRow = Milestones & { id: string; pin: string }

/**
 * Everyone, for the People list: names, Youth or YA, and when they were last
 * seen. No address, birthday or number. A list doesn't need them, and it opens
 * without a PIN.
 */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, marks] = await Promise.all([
      loadRoster(supabase),
      fetchAll<MilestoneRow>((from, to) =>
        supabase
          .from("members")
          .select("id, pin, completed_reach, completed_fresh_start, completed_freedom_day, completed_grand_day, baptized_in_water")
          .order("id")
          .range(from, to)
          .returns<MilestoneRow[]>(),
      ),
    ])
    const { timeline } = roster
    const markOf = new Map(marks.map((mark) => [mark.id, mark]))
    const brief = await briefs(supabase, roster.people, roster.today)

    const people: (PersonListItem & { pinUnset: boolean })[] = roster.people.map((person) => {
      const progress = timeline.progress(person.id)
      const { id, pin, ...milestones } = markOf.get(person.id)!
      void id
      return {
        ...brief.get(person.id)!,
        guest: person.is_guest === true,
        admin: person.is_admin,
        steps: progress.steps,
        lastSeen: progress.last ? { name: progress.last.name, day: progress.last.event_date } : null,
        kind: timeline.care(person.id),
        milestones,
        pinUnset: pin === UNSET_PIN && person.is_guest !== true,
      }
    })
    return NextResponse.json({ people })
  } catch (error) {
    console.error("people list error:", error)
    return NextResponse.json({ error: "Couldn't load people. Please try again." }, { status: 500 })
  }
}

/**
 * Someone new at a Lifeline, typed in by whoever leads it. As at the door, a
 * name is enough, and if they may be on file already it asks first (409, with
 * who it might be).
 *
 * Sending the same form again is safe. `clientId` is made when the form opens,
 * and a second try lands on the same person.
 *
 * With { ask: true } it only asks whether they're on file already, and saves
 * nothing: someone who was at a meeting goes on file together with it.
 *
 * POST { lifelineId, clientId, member: { first_name, last_name, contact_number? }, sure? }
 * POST { ask: true, member }
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, problem } = cleanMemberInput((body.member ?? {}) as Record<string, unknown>, ["first_name", "last_name", "contact_number"])
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!values.first_name || !values.last_name) return NextResponse.json({ error: "First and last name, please." }, { status: 400 })
  if (body.ask === true) return (await askFirst(createRouteHandlerClient(), values)) ?? NextResponse.json({ ok: true })

  const { lifelineId, clientId } = body
  if (!isUuid(lifelineId) || !isUuid(clientId)) {
    return NextResponse.json({ error: "Something's missing. Close this and try again." }, { status: 400 })
  }
  try {
    return await addToLifeline(createRouteHandlerClient(), values, { lifelineId, email: guestEmail(clientId), sure: body.sure === true })
  } catch (error) {
    console.error("new person error:", error)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
}

/** Who it might be, for a leader to say. Null when nobody on file is like them. */
async function askFirst(supabase: SupabaseClient, values: Record<string, unknown>): Promise<NextResponse | null> {
  const people = await maybeSame(supabase, values)
  return people.length > 0 ? NextResponse.json({ error: "Someone like this is already on file.", code: "MAYBE_SAME", people }, { status: 409 }) : null
}

/** Throws when the database doesn't answer. */
async function addToLifeline(
  supabase: SupabaseClient,
  values: Record<string, unknown>,
  { lifelineId, email, sure }: { lifelineId: string; email: string; sure: boolean },
): Promise<NextResponse> {
  const [lifeline, before] = await Promise.all([
    supabase.from("lifelines").select("id").eq("id", lifelineId).maybeSingle(),
    supabase.from("members").select("id").eq("email", email).maybeSingle(),
  ])
  if (isMissing(lifeline.error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (lifeline.error ?? before.error) throw new Error((lifeline.error ?? before.error)!.message)
  if (!lifeline.data) return NextResponse.json({ error: "That Lifeline no longer exists." }, { status: 404 })

  // On file already when this very form was sent before and the reply got lost.
  const asked = before.data || sure ? null : await askFirst(supabase, values)
  if (asked) return asked
  // Nobody has asked them about the privacy policy yet, so nothing says they accepted it.
  const { data: member, error } = await supabase
    .from("members")
    .upsert({ ...values, email, is_guest: true }, { onConflict: "email" })
    .select(MEMBER_COLUMNS)
    .single<Member>()
  if (error) throw new Error(error.message)
  const joined = await supabase
    .from("lifeline_people")
    .upsert({ lifeline_id: lifelineId, member_id: member.id }, { onConflict: "lifeline_id,member_id", ignoreDuplicates: true })
  if (joined.error) throw new Error(joined.error.message)
  afterResponse(() => pushMemberToSheets(member))
  return NextResponse.json({ ok: true, memberId: member.id })
}
