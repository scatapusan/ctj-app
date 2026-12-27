import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireFreshPin } from "@/lib/admin-auth"
import { writeSession } from "@/lib/admin-session"
import { afterResponse } from "@/lib/after-response"
import type { PersonDetail } from "@/lib/api-types"
import { pushMemberToSheets, removeFromSheets } from "@/lib/attend-sheets"
import { loadDiscipling } from "@/lib/discipling"
import { disciplingOf } from "@/lib/discipling-rules"
import { isSheetsConfigured } from "@/lib/google-sheets"
import { ageGroup, came, onRecord, treatAsMinor, type MilestoneKey } from "@/lib/insights"
import { logAction } from "@/lib/leader-log"
import { addDays, ageOn, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { hopesToShow } from "@/lib/name-match"
import { pinForNewLeader } from "@/lib/new-leader"
import { isGuestEmail } from "@/lib/new-person"
import { loadFollowUps } from "@/lib/people"
import { removePhotos, signPhoto } from "@/lib/photos"
import { UNSET_PIN } from "@/lib/pin"
import { forgetAllTries } from "@/lib/pin-gate"
import { randomPin } from "@/lib/pin-server"
import { fullName, loadRoster, type PersonRow } from "@/lib/roster"
import { loadWalks } from "@/lib/sheet-walks"
import { loadLibrary } from "@/lib/studies/library"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { talksWith } from "@/lib/talks"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isEmail, isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

const GONE = () => NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
const ALREADY_MEMBER = () => NextResponse.json({ error: "They're already a member." }, { status: 409 })
const NO_STORE = { headers: { "Cache-Control": "no-store, private" } }

const MILESTONES: MilestoneKey[] = [
  "completed_reach",
  "completed_fresh_start",
  "completed_freedom_day",
  "completed_grand_day",
  "baptized_in_water",
]

/** What any leader may correct: how to reach someone, and where they are in the church. */
const CORE_FIELDS = [
  "nickname",
  "birthdate",
  "contact_number",
  "facebook_link",
  "address",
  "emergency_contact_name",
  "emergency_contact_number",
  "discipler_name",
  "lifeline_leader",
  "ministry_involvements",
] as const

/** Names are how someone is found and what goes on every record, so admins only. */
const ADMIN_FIELDS = [
  ...CORE_FIELDS,
  "first_name",
  "middle_name",
  "last_name",
  "gender",
  "occupation",
  "father_name",
  "mother_name",
  "disciples",
  "prospect_disciples",
  "lifeline_co_leaders",
  "lifeline_members",
  "date_joined_ctjcc",
  "spiritual_birthday",
] as const

const named = ({ first_name: firstName, last_name: lastName, nickname }: PersonRow) => ({ firstName, lastName, nickname })

/** One person's whole record. Needs a recent PIN: it has their address and their parents' numbers. */
export async function GET(_request: Request, { params }: Params) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return GONE()

  const supabase = createRouteHandlerClient()
  try {
    const [{ data: row, error }, roster, { data: attendance, error: attendanceError }, followUps, invited, discipling, library, talks] =
      await Promise.all([
        supabase.from("members").select(`${MEMBER_COLUMNS},pin`).eq("id", id).maybeSingle<Member & { pin: string }>(),
        loadRoster(supabase),
        supabase
          .from("attendance")
          .select("id, event_id, status, checked_in_at, attended_at, guardian_name, guardian_contact")
          .eq("member_id", id)
          .order("checked_in_at", { ascending: false }),
        loadFollowUps(supabase),
        supabase.from("members").select("invited_by").eq("id", id).maybeSingle(),
        loadDiscipling(supabase),
        loadLibrary(supabase),
        talksWith(supabase, id),
      ])
    if (error) throw new Error(error.message)
    if (attendanceError) throw new Error(attendanceError.message)
    if (!row) return GONE()

    const { pin, ...member } = row
    const progress = roster.timeline.progress(id)
    const signUp = member.emergency_contact_number ? undefined : attendance?.find((entry) => entry.guardian_contact)
    const yearStart = addDays(roster.today, -365)
    const leaderWith = (leaderId: string | null) => {
      const leader = roster.personById.get(leaderId ?? "")
      return leader ? { memberId: leader.id, name: fullName(leader) } : null
    }

    const detail: PersonDetail = {
      member: {
        ...member,
        photo_path: member.photo_url,
        photo_url: await signPhoto(supabase, member.photo_url),
        invited_by: isMissing(invited.error) ? null : ((invited.data?.invited_by as string | null) ?? null),
      },
      group: ageGroup(member.birthdate, roster.today),
      age: ageOn(member.birthdate, roster.today),
      minor: treatAsMinor(member.birthdate, roster.today),
      signUpGuardian: signUp
        ? { name: (signUp.guardian_name as string | null) ?? null, number: signUp.guardian_contact as string }
        : null,
      steps: progress.steps,
      kind: roster.timeline.care(id),
      attendance: (attendance ?? []).flatMap((entry) => {
        const event = roster.eventById.get(entry.event_id as string)
        const attended = came(entry as { status?: string | null })
        if (event && !onRecord(entry as { status?: string | null }, event, roster.today)) return []
        return {
          attendanceId: entry.id as string,
          eventId: entry.event_id as string,
          eventName: event?.name ?? "An event that was deleted",
          day: event?.event_date ?? String(entry.checked_in_at).slice(0, 10),
          state: attended ? ("attended" as const) : ("registered" as const),
          at: (attended ? (entry.attended_at ?? entry.checked_in_at) : entry.checked_in_at) as string,
        }
      }),
      year: roster.timeline.held
        .filter((event) => event.event_date > yearStart)
        .map((event) => ({
          eventId: event.id,
          name: event.name,
          day: event.event_date,
          came: roster.timeline.attendees(event.id).includes(id),
        })),
      pinUnset: pin === UNSET_PIN,
      followUps: followUps.rows
        .filter((entry) => entry.member_id === id)
        .map((entry) => ({ action: entry.action, by: entry.leader_name, at: entry.created_at })),
      talks: [
        ...talks.map(({ id, talked_on, how, leader_id }) => ({ id, day: talked_on.slice(0, 10), how, by: leaderWith(leader_id) })),
        ...followUps.rows
          .filter((tap) => tap.member_id === id && (tap.action === "messaged" || tap.action === "replied"))
          .map((tap) => ({ id: tap.id, day: manilaDay(tap.created_at), how: "messaged" as const, by: leaderWith(tap.leader_id), followUp: true as const })),
      ].sort((a, b) => b.day.localeCompare(a.day)),
      discipling: discipling.enabled
        ? disciplingOf(id, { ...discipling, studies: library.studies }, (other) => {
            const person = roster.personById.get(other)
            return person ? fullName(person) : null
          })
        : null,
      sheet: isSheetsConfigured(),
    }
    // Nobody is told that someone hopes to disciple them, and leaders are somebody's hope too. Nor when it's only typed.
    const { memberId } = guard.session
    if (id !== memberId) {
      detail.member.prospect_disciples = hopesToShow(member.prospect_disciples, named(roster.personById.get(memberId)!), roster.people.map(named))
    }
    if (detail.discipling) {
      if (id === memberId) detail.discipling.hopedBy = []
      detail.discipling.hopesFor = detail.discipling.hopesFor.filter((one) => one.memberId !== memberId)
    }
    return NextResponse.json(detail, NO_STORE)
  } catch (error) {
    console.error("person detail error:", error)
    return NextResponse.json({ error: "Couldn't load this person. Please try again." }, { status: 500 })
  }
}

/**
 * Change one thing about someone.
 *
 *   setMilestone   { milestone, value }   core and admin
 *   updateDetails  { fields }             core and admin (names and email: admin)
 *   makeMember     { email }              core and admin; a guest becomes a member
 *   toggleAdmin / toggleCore { value }    admin; a new leader starts with a new PIN,
 *                                         or with none when codes get through by email
 *   resetPin                              admin; returns the new PIN, once
 *
 * A leader signs in with a code sent to their email, so whoever sets that email
 * decides who opens the console: only ever an admin, and it's in the log.
 */
export async function PATCH(request: Request, { params }: Params) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response
  const { session } = guard
  const { id } = await params
  if (!isUuid(id)) return GONE()

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const action = typeof body.action === "string" ? body.action : ""
  const admin = session.role === "admin"
  if (["toggleAdmin", "toggleCore", "resetPin"].includes(action) && !admin) {
    return NextResponse.json({ error: "Only an admin can do that." }, { status: 403 })
  }

  const supabase = createRouteHandlerClient()
  const { data: member, error: readError } = await supabase
    .from("members")
    .select("id, email, is_admin, is_youth_ya_core, is_guest")
    .eq("id", id)
    .maybeSingle()
  if (readError) {
    console.error("person read error:", readError.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!member) return GONE()
  const leads = member.is_admin || member.is_youth_ya_core

  let patch: Record<string, unknown> = {}
  let newPin: string | null = null

  switch (action) {
    case "setMilestone": {
      if (!MILESTONES.includes(body.milestone as MilestoneKey) || typeof body.value !== "boolean") {
        return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
      }
      patch = { [body.milestone as string]: body.value }
      break
    }
    case "updateDetails": {
      const { values, problem } = cleanMemberInput(
        (body.fields ?? {}) as Record<string, unknown>,
        admin ? ADMIN_FIELDS : CORE_FIELDS,
      )
      if (problem) return NextResponse.json({ error: problem }, { status: 400 })
      patch = values
      // Their email is how they are found, so a mistyped one locks them out of
      // checking in, and they can't fix it themselves.
      const typed = (body.fields as Record<string, unknown> | undefined)?.email
      if (admin && typed !== undefined && !member.is_guest) {
        const email = typeof typed === "string" ? typed.trim().toLowerCase() : ""
        if (!isEmail(email) || isGuestEmail(email)) return NextResponse.json({ error: "Check the email address." }, { status: 400 })
        if (email !== member.email) patch.email = email
      }
      if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 })
      break
    }
    case "makeMember": {
      const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
      if (!isEmail(email) || isGuestEmail(email)) {
        return NextResponse.json({ error: "Type their email, so they can check in with it." }, { status: 400 })
      }
      if (!member.is_guest) return ALREADY_MEMBER()
      if (leads && !admin) {
        return NextResponse.json({ error: "They're a leader, so only an admin can set their email." }, { status: 403 })
      }
      patch = { email, is_guest: false }
      break
    }
    case "toggleAdmin":
    case "toggleCore": {
      const value = body.value === true
      if (value && member.is_guest) {
        return NextResponse.json({ error: "They're a guest, with no email to sign in with. Make them a member first." }, { status: 409 })
      }
      if (action === "toggleAdmin" && !value) {
        // Without this the last admin can lock everyone out of the console.
        const { count } = await supabase.from("members").select("id", { count: "exact", head: true }).eq("is_admin", true)
        if ((count ?? 0) <= 1) {
          return NextResponse.json({ error: "They're the only admin. Make someone else an admin first." }, { status: 409 })
        }
      }
      patch = { [action === "toggleAdmin" ? "is_admin" : "is_youth_ya_core"]: value }
      if (value && !leads) {
        const start = await pinForNewLeader()
        patch.pin = start.pin
        newPin = start.toPassOn
      }
      break
    }
    case "resetPin":
      newPin = randomPin(leads ? 6 : 4)
      patch = { pin: newPin }
      break
    default:
      return NextResponse.json({ error: "Unknown action." }, { status: 400 })
  }

  // Only when their own details change. Birthdays from the old app that nobody
  // has edited still need putting right (see /api/admin/repairs), and this date
  // is how they are told apart: recording a seminar mustn't look like an edit.
  if (action === "updateDetails" || action === "makeMember") patch.updated_at = new Date().toISOString()

  const theirs = supabase.from("members").update(patch).eq("id", id)
  // Still a guest as it's saved: an admin may be making them a leader this very second, with another email.
  const { data: saved, error } = await (action === "makeMember" ? theirs.eq("is_guest", true) : theirs)
    .select(MEMBER_COLUMNS)
    .maybeSingle<Member>()
  if (error?.code === "23505") {
    return NextResponse.json({ error: "Someone else already uses that email." }, { status: 409 })
  }
  if (error) {
    console.error(`person ${action} error:`, error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!saved) return action === "makeMember" ? ALREADY_MEMBER() : GONE()
  if (patch.pin) await forgetAllTries(supabase, saved)

  if (action === "toggleAdmin") await logAction(session, body.value === true ? "grant_admin" : "remove_admin", { subjectId: id })
  if (action === "toggleCore") await logAction(session, body.value === true ? "grant_core" : "remove_core", { subjectId: id })
  if (action === "resetPin") await logAction(session, "reset_pin", { subjectId: id })
  if (patch.email && (action === "updateDetails" || leads)) await logAction(session, "change_email", { subjectId: id })
  // A leader with a new email signs in again everywhere. Not here, for an admin who has just changed their own.
  if (patch.email && id === session.memberId) await writeSession({ ...session, email: saved.email })
  if (!saved.is_guest) afterResponse(() => pushMemberToSheets(saved, member.email as string))

  // The one time a PIN is ever sent: to the admin who has to pass it on.
  return NextResponse.json({ ok: true, ...(newPin ? { pin: newPin } : {}) }, NO_STORE)
}

/**
 * Erase someone: their record, everything they signed up for, every photo, and
 * their rows in the Google Sheet. Admin, with a recent PIN. A parent's right to
 * have this done is in the privacy policy, so it has to be complete, and it has
 * to say so when it isn't: -> { ok, sheet: "none" | "removed" | "left" }
 */
export async function DELETE(_request: Request, { params }: Params) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return GONE()
  if (id === guard.session.memberId) {
    return NextResponse.json({ error: "You can't delete your own account." }, { status: 409 })
  }

  const supabase = createRouteHandlerClient()
  const [{ data: member, error: readError }, { data: rows, error: rowsError }, { others, error: othersError }] = await Promise.all([
    supabase.from("members").select("email, photo_url").eq("id", id).maybeSingle(),
    supabase.from("attendance").select("baby_photo_url").eq("member_id", id).not("baby_photo_url", "is", null),
    whoNamesThemInTheSheet(supabase, id),
  ])
  const failed = readError ?? rowsError ?? othersError
  if (failed) {
    console.error("person delete read error:", failed.message)
    return NextResponse.json({ error: "Couldn't delete them. Nothing was changed." }, { status: 500 })
  }
  if (!member) return GONE()

  const { error } = await supabase.from("members").delete().eq("id", id)
  if (error) {
    console.error("person delete error:", error.message)
    return NextResponse.json({ error: "Couldn't delete them. Nothing was changed." }, { status: 500 })
  }
  await removePhotos(supabase, [member.photo_url as string | null, ...(rows ?? []).map((row) => row.baby_photo_url as string)])
  await logAction(guard.session, "delete_member", { subjectId: id })
  return NextResponse.json({ ok: true, sheet: await removeFromSheets(member.email as string, others) })
}

/** In the Google Sheet their name is in the rows of the people they walk with. Once they're gone, nothing says whose those are. */
async function whoNamesThemInTheSheet(supabase: SupabaseClient, id: string): Promise<{ others: string[]; error?: Error }> {
  if (!isSheetsConfigured()) return { others: [] }
  try {
    return { others: (await loadWalks(supabase)).around(id) }
  } catch (error) {
    return { others: [], error: error as Error }
  }
}
