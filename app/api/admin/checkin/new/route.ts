import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import type { MaybeSame } from "@/lib/api-types"
import { pushRegistrationToSheets } from "@/lib/attend-sheets"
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

export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(body.eventId) || !isUuid(body.clientId)) {
    return NextResponse.json({ error: "Something's missing. Close this and try again." }, { status: 400 })
  }
  const { values, problem } = cleanMemberInput((body.member ?? {}) as Record<string, unknown>, FIELDS)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!values.first_name || !values.last_name) {
    return NextResponse.json({ error: "First and last name, please." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const { data: event } = await supabase.from("events").select("id, registration_mode").eq("id", body.eventId).maybeSingle()
  if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  if (event.registration_mode === "retreat") {
    return NextResponse.json({ error: "Retreat walk-ins use the retreat form." }, { status: 409 })
  }

  const email = guestEmail(body.clientId)
  const { data: already } = await supabase.from("members").select("id").eq("email", email).maybeSingle()
  if (!already && body.sure !== true) {
    try {
      const alike = await findLookalikes(supabase, {
        firstName: values.first_name as string,
        lastName: values.last_name as string,
        contactNumber: values.contact_number as string | null,
      })
      if (alike.length > 0) {
        const lastSeen = await describeLookalikes(supabase, alike.map((person) => person.id))
        const people: MaybeSame[] = alike.slice(0, 4).map((person) => ({
          memberId: person.id,
          name: fullName(person),
          nickname: person.nickname,
          lastSeen: lastSeen.get(person.id) ?? null,
        }))
        return NextResponse.json({ error: "Someone like this is already on file.", code: "MAYBE_SAME", people }, { status: 409 })
      }
    } catch (error) {
      // Not worth stopping the queue for: a duplicate can be tidied up later.
      console.error("lookalike check failed:", error)
    }
  }

  const { data, error } = await supabase.rpc("register_and_checkin", {
    p_member: { ...values, email, is_guest: true },
    p_event_id: body.eventId,
  })
  if (error && error.code !== "23505") {
    console.error("door registration error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }

  // 23505: this very form was saved a moment ago and the reply got lost.
  let memberId = already?.id as string | undefined
  if (!error) {
    const created = (Array.isArray(data) ? data[0] : data) as Member
    memberId = created.id
    await saveInvitedBy(supabase, created.id, typeof body.invitedBy === "string" ? body.invitedBy.trim() : null)
    afterResponse(() => pushRegistrationToSheets(supabase, created, body.eventId as string))
  }
  const { data: row } = await supabase
    .from("attendance")
    .select("id, member_id, attended_at, checked_in_at")
    .eq("event_id", body.eventId)
    .eq("member_id", memberId ?? "")
    .maybeSingle()
  return NextResponse.json({
    ok: true,
    memberId,
    attendanceId: row?.id ?? null,
    attendedAt: row?.attended_at ?? row?.checked_in_at ?? new Date().toISOString(),
  })
}
