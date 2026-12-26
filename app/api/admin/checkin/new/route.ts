import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import type { MaybeSame } from "@/lib/api-types"
import { arrive } from "@/lib/arrive"
import { pushAttendanceToSheets, pushMemberToSheets } from "@/lib/attend-sheets"
import { arrivalStamp, manilaDay } from "@/lib/manila"
import { describeLookalikes, findLookalikes, guestEmail, saveInvitedBy } from "@/lib/new-person"
import { fullName } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isUuid } from "@/lib/validate"

/**
 * A new face at the door, typed in by a leader.
 *
 * Only a name is needed: nobody should be turned away, or hold up the queue,
 * for a missing detail. If someone on file has the same name or number, it asks
 * before adding a second record (409, with who it might be).
 *
 * Sending the same form again is safe. `clientId` is made when the form opens,
 * and a second try lands on the same person.
 *
 * POST { eventId, clientId, member: { first_name, last_name, nickname?,
 *        birthdate?, contact_number?, emergency_contact_name?,
 *        emergency_contact_number? }, invitedBy?, sure? }
 */
const FIELDS = [
  "first_name",
  "last_name",
  "nickname",
  "birthdate",
  "contact_number",
  "emergency_contact_name",
  "emergency_contact_number",
] as const

type Values = Record<string, unknown>

export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(body.eventId) || !isUuid(body.clientId)) {
    return NextResponse.json({ error: "Something's missing. Close this and try again." }, { status: 400 })
  }
  const { values, problem } = cleanMemberInput((body.member ?? {}) as Values, FIELDS)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!values.first_name || !values.last_name) {
    return NextResponse.json({ error: "First and last name, please." }, { status: 400 })
  }

  try {
    return await addNewFace(createRouteHandlerClient(), values, {
      eventId: body.eventId,
      email: guestEmail(body.clientId),
      invitedBy: typeof body.invitedBy === "string" ? body.invitedBy.trim() : null,
      sure: body.sure === true,
    })
  } catch (error) {
    console.error("new face error:", error)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
}

/** Throws when the database doesn't answer. */
async function addNewFace(
  supabase: SupabaseClient,
  values: Values,
  { eventId, email, invitedBy, sure }: { eventId: string; email: string; invitedBy: string | null; sure: boolean },
): Promise<NextResponse> {
  const { data: event, error: eventError } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle()
  if (eventError) throw new Error(eventError.message)
  if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  if (event.registration_mode === "retreat") {
    return NextResponse.json({ error: "Retreat walk-ins use the retreat form." }, { status: 409 })
  }

  let made: Member | null = null
  // On file already when this very form was sent before and the reply got lost.
  let memberId = await findByEmail(supabase, email)
  if (!memberId && !sure) {
    const people = await maybeSame(supabase, values)
    // Sent twice at once, it finds whoever its twin has just added.
    if (people.length > 0) memberId = await findByEmail(supabase, email)
    if (people.length > 0 && !memberId) {
      return NextResponse.json({ error: "Someone like this is already on file.", code: "MAYBE_SAME", people }, { status: 409 })
    }
  }
  if (!memberId) {
    const { data, error } = await supabase.rpc("register_and_checkin", {
      p_member: { ...values, email, is_guest: true },
      p_event_id: eventId,
    })
    // 23505: the same form got here twice at once, and the other one was quicker.
    if (error && error.code !== "23505") throw new Error(error.message)
    if (!error) made = (Array.isArray(data) ? data[0] : data) as Member
    memberId = made?.id ?? (await findByEmail(supabase, email))
    if (!memberId) throw new Error("the person we just added has gone")
  }

  // The database function writes that they came just now and accepted the privacy
  // policy. On last month's list they came last month, and nobody has asked them
  // about the policy. A second try may also have a typo fixed.
  const at = arrivalStamp(event.event_date, event.start_time)
  const over = manilaDay(at) !== manilaDay()
  const [details, times] = await Promise.all([
    supabase.from("members").update({ ...values, privacy_consent_at: null }).eq("id", memberId),
    over
      ? supabase.from("attendance").update({ checked_in_at: at, attended_at: at }).eq("event_id", eventId).eq("member_id", memberId)
      : null,
    saveInvitedBy(supabase, memberId, invitedBy),
  ])
  const failed = details.error ?? times?.error
  if (failed) throw new Error(failed.message)

  // They're in, unless another leader undid it between two tries. This makes sure, and says since when.
  const { attendanceId, at: attendedAt } = await arrive(supabase, { eventId, memberId, at })
  if (made) {
    const member = made
    afterResponse(async () => {
      await pushMemberToSheets(member)
      await pushAttendanceToSheets(supabase, member, eventId, attendedAt)
    })
  }
  return NextResponse.json({ ok: true, memberId, attendanceId, attendedAt })
}

async function findByEmail(supabase: SupabaseClient, email: string): Promise<string | undefined> {
  const { data, error } = await supabase.from("members").select("id").eq("email", email).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.id
}

/** Who on file this could be, the likeliest first. */
async function maybeSame(supabase: SupabaseClient, values: Values): Promise<MaybeSame[]> {
  try {
    const alike = await findLookalikes(supabase, {
      firstName: values.first_name as string,
      lastName: values.last_name as string,
      nickname: values.nickname as string | null,
      birthdate: values.birthdate as string | null,
      contactNumber: values.contact_number as string | null,
      guardianNumber: values.emergency_contact_number as string | null,
    })
    const lastSeen = await describeLookalikes(supabase, alike.map((person) => person.id))
    return alike.slice(0, 4).map((person) => ({
      memberId: person.id,
      name: fullName(person),
      nickname: person.nickname,
      lastSeen: lastSeen.get(person.id) ?? null,
    }))
  } catch (error) {
    // Not worth stopping the queue for: a duplicate can be tidied up later.
    console.error("lookalike check failed:", error)
    return []
  }
}
