import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireFreshPin } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import type { LeaderToBe, MaybeSame } from "@/lib/api-types"
import { pushMemberToSheets } from "@/lib/attend-sheets"
import { logAction } from "@/lib/leader-log"
import { ageOn } from "@/lib/manila"
import { pinForNewLeader } from "@/lib/new-leader"
import { describeLookalikes, findLookalikes, isGuestEmail } from "@/lib/new-person"
import { forgetAllTries } from "@/lib/pin-gate"
import { fullName } from "@/lib/roster"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isEmail, isUuid } from "@/lib/validate"

const COULDNT = () => NextResponse.json({ error: "Couldn't do that just now. Please try again." }, { status: 500 })

const COLUMNS = "id, email, first_name, last_name, nickname, birthdate, is_admin, is_youth_ya_core, is_guest"
type OnFile = Pick<
  Member,
  "id" | "email" | "first_name" | "last_name" | "nickname" | "birthdate" | "is_admin" | "is_youth_ya_core" | "is_guest"
>

const leaderToBe = (person: OnFile): LeaderToBe => ({
  memberId: person.id,
  name: fullName(person),
  age: ageOn(person.birthdate),
  email: person.is_guest ? null : person.email,
  leads: person.is_admin || person.is_youth_ya_core,
})

/** People on file with a name like this one, the likeliest first. */
async function whoItMightBe(supabase: SupabaseClient, firstName: string, lastName: string): Promise<(LeaderToBe & MaybeSame)[]> {
  const ids = (await findLookalikes(supabase, { firstName, lastName })).slice(0, 4).map(({ id }) => id)
  if (ids.length === 0) return []
  const [{ data, error }, lastSeen] = await Promise.all([
    supabase.from("members").select(COLUMNS).in("id", ids).returns<OnFile[]>(),
    describeLookalikes(supabase, ids),
  ])
  if (error) throw new Error(error.message)
  return [...data]
    .sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
    .map((person) => ({ ...leaderToBe(person), nickname: person.nickname, lastSeen: lastSeen.get(person.id) ?? null }))
}

/**
 * Give someone a leader sign-in. Admin, with a recent PIN.
 *
 * It opens every member's address to them, so nobody on file gets it by
 * accident: one wrong autocomplete could pick a fifteen-year-old. If the email
 * is someone's already, it says whose (409 EXISTS). If it isn't, but someone
 * with that name is on file, it says who that might be (409 MAYBE_SAME), because
 * two records of one person can't be joined again. Nothing changes until the
 * admin answers.
 *
 * POST { email, role, firstName?, lastName? }   and to answer, one of
 *        confirm: true                          yes, whoever has that email
 *        confirm: true, memberId, changeEmail   yes, this person; use the typed email from now on?
 *        sure: true                             no, someone new
 *   -> { ok, email, role, pin }                 pin is null when a code gets through to them by email,
 *                                               and for a core leader made an admin, who keeps theirs
 */
export async function POST(request: Request) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const role = body.role
  if (!isEmail(email) || isGuestEmail(email)) return NextResponse.json({ error: "Check the email address." }, { status: 400 })
  if (role !== "admin" && role !== "core") return NextResponse.json({ error: "Pick core leader or admin." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const picked = isUuid(body.memberId) ? body.memberId : null
  const { data: existing, error: readError } = await supabase
    .from("members")
    .select(COLUMNS)
    .eq(picked ? "id" : "email", picked ?? email)
    .maybeSingle<OnFile>()
  if (readError) {
    console.error("invite read error:", readError.message)
    return COULDNT()
  }
  if (picked && !existing) return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })

  const flags = role === "admin" ? { is_admin: true, is_youth_ya_core: true } : { is_youth_ya_core: true }
  let pin: string | null = null
  let saved: Member

  if (existing) {
    const already = role === "admin" ? existing.is_admin : existing.is_admin || existing.is_youth_ya_core
    if (already) {
      return NextResponse.json(
        { error: `${fullName(existing)} already has this access.`, code: "HAS_ACCESS", memberId: existing.id },
        { status: 409 },
      )
    }
    if (body.confirm !== true) {
      return NextResponse.json(
        { error: "That email belongs to someone already on file.", code: "EXISTS", person: leaderToBe(existing) },
        { status: 409 },
      )
    }
    const patch: Record<string, unknown> = { ...flags, is_guest: false }
    if (!leaderToBe(existing).leads) {
      const start = await pinForNewLeader()
      patch.pin = start.pin
      pin = start.toPassOn
    }
    // A guest has no email of their own, so there is none to keep.
    const newEmail = email !== existing.email && (existing.is_guest || body.changeEmail === true)
    if (newEmail) Object.assign(patch, { email, updated_at: new Date().toISOString() })

    const { data, error } = await supabase
      .from("members")
      .update(patch)
      .eq("id", existing.id)
      .select(MEMBER_COLUMNS)
      .single<Member>()
    if (error?.code === "23505") return NextResponse.json({ error: "Someone else already uses that email." }, { status: 409 })
    if (error) {
      console.error("invite update error:", error.message)
      return COULDNT()
    }
    saved = data
    if (patch.pin) await forgetAllTries(supabase, saved)
    if (newEmail) await logAction(guard.session, "change_email", { subjectId: existing.id })
  } else {
    const { values, problem } = cleanMemberInput(
      { first_name: body.firstName, last_name: body.lastName },
      ["first_name", "last_name"],
    )
    if (problem || !values.first_name || !values.last_name) {
      return NextResponse.json({ error: "Type their first and last name." }, { status: 400 })
    }
    const [firstName, lastName] = [values.first_name as string, values.last_name as string]
    if (body.sure !== true) {
      try {
        const people = await whoItMightBe(supabase, firstName, lastName)
        if (people.length > 0) {
          return NextResponse.json({ error: "Someone like this is already on file.", code: "MAYBE_SAME", people }, { status: 409 })
        }
      } catch (error) {
        console.error("invite lookalike error:", error)
        return COULDNT()
      }
    }
    const start = await pinForNewLeader()
    pin = start.toPassOn
    const { data, error } = await supabase
      .from("members")
      .insert({ email, first_name: firstName, last_name: lastName, pin: start.pin, ...flags })
      .select(MEMBER_COLUMNS)
      .single<Member>()
    if (error) {
      console.error("invite insert error:", error.message)
      return COULDNT()
    }
    saved = data
  }

  await logAction(guard.session, "invite_leader", { subjectId: saved.id })
  afterResponse(() => pushMemberToSheets(saved, existing?.email))
  return NextResponse.json({ ok: true, email: saved.email, role, pin }, { headers: { "Cache-Control": "no-store, private" } })
}
