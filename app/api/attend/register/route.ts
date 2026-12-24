import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import { pushAttendanceToSheets, pushRegistrationToSheets } from "@/lib/attend-sheets"
import { openForCheckIn, passFor } from "@/lib/check-in"
import { treatAsMinor } from "@/lib/insights"
import { findLookalikes, guestEmail, saveInvitedBy } from "@/lib/new-person"
import { rememberPeople } from "@/lib/people-cookie"
import { newPinProblem } from "@/lib/pin"
import { toUploadedPhotoPath } from "@/lib/photos"
import { getClientIp } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { throttle, tooMany } from "@/lib/throttle"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isEmail, isUuid } from "@/lib/validate"

/**
 * "Bago ako dito." One short card for everyone new, and they're checked in.
 *
 * This replaced a 35-field form that asked a fourteen-year-old at the door for
 * the "Names of Disciples". Everything else waits for their profile.
 *
 * With an email they become a member. Without one they are a guest, filed under
 * an id made when the form opened, so tapping twice on bad signal lands on the
 * same person instead of making two.
 *
 * Privilege flags are never read from the request, here or in the database.
 *
 * POST { eventId, clientId, email?, member, invitedBy?, pin?, privacyConsent,
 *        guardianConsent?, remember? }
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
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(body.eventId) || !isUuid(body.clientId)) {
    return NextResponse.json({ error: "Something's missing. Please start again." }, { status: 400 })
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  if (email && !isEmail(email)) {
    return NextResponse.json({ error: "Check your email address.", field: "email" }, { status: 400 })
  }
  const { values, problem } = cleanMemberInput((body.member ?? {}) as Record<string, unknown>, FIELDS)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!values.first_name || !values.last_name) {
    return NextResponse.json({ error: "First and last name, please." }, { status: 400 })
  }
  if (body.privacyConsent !== true) {
    return NextResponse.json({ error: "Please agree to the privacy policy first." }, { status: 400 })
  }
  // A thirteen-year-old's own tick isn't enough under the Data Privacy Act.
  if (treatAsMinor(values.birthdate as string | null) && body.guardianConsent !== true) {
    return NextResponse.json({ error: "Please confirm that your parent or guardian knows you're joining." }, { status: 400 })
  }
  if (body.pin !== undefined && body.pin !== "") {
    const pinProblem = newPinProblem(body.pin)
    if (pinProblem) return NextResponse.json({ error: pinProblem, field: "pin" }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  // A room of first-timers on one Wi-Fi gets through. A script doesn't.
  const allowed = await throttle(supabase, { scope: "register", id: getClientIp(request), limit: 100, windowSeconds: 600 })
  if (!allowed.ok) return tooMany(allowed)

  const { event, problem: closed } = await openForCheckIn(body.eventId)
  if (closed !== null) return NextResponse.json({ error: closed, code: "NOT_OPEN" }, { status: 409 })

  // Have they been here before, as a guest or under another email? Match only
  // when the number AND the first name agree. Their record is left as it is:
  // a number is enough to check in with, not to change someone's email.
  if (values.contact_number) {
    try {
      const alike = await findLookalikes(supabase, {
        firstName: values.first_name as string,
        lastName: values.last_name as string,
        contactNumber: values.contact_number as string,
      })
      const same = alike.find(
        (other) =>
          other.sameMobile && other.first_name.trim().toLowerCase() === (values.first_name as string).toLowerCase(),
      )
      if (same) return await checkInExisting(same.id, true)
    } catch (error) {
      // A possible duplicate is easier to fix later than a queue is now.
      console.error("returning guest check failed:", error)
    }
  }

  const { data, error } = await supabase.rpc("register_and_checkin", {
    p_member: {
      ...values,
      email: email || guestEmail(body.clientId),
      is_guest: !email,
      photo_url: toUploadedPhotoPath(body.photo),
      ...(typeof body.pin === "string" && body.pin ? { pin: body.pin } : {}),
    },
    p_event_id: event.id,
  })

  if (error?.code === "23505") {
    // Either this same form again (the first reply got lost), or an email that
    // is already on file.
    const { data: existing } = await supabase
      .from("members")
      .select("id, first_name")
      .eq("email", email || guestEmail(body.clientId))
      .maybeSingle()
    const sameForm = !email || existing?.first_name?.toLowerCase() === (values.first_name as string).toLowerCase()
    if (existing && sameForm) return await checkInExisting(existing.id as string)
    return NextResponse.json(
      { error: "Someone's already using that email. Go back and check in with it, or use another.", field: "email" },
      { status: 409 },
    )
  }
  if (error) {
    console.error("register error:", error.message)
    return NextResponse.json({ error: "That didn't go through. Your answers are still here, so please try again." }, { status: 500 })
  }

  const created = (Array.isArray(data) ? data[0] : data) as Member
  await saveInvitedBy(supabase, created.id, typeof body.invitedBy === "string" ? body.invitedBy.trim() : null)
  afterResponse(() => pushRegistrationToSheets(supabase, created, event.id))
  if (body.remember === true) await rememberPeople([created.id])

  const { data: row } = await supabase
    .from("attendance")
    .select("attended_at, checked_in_at")
    .eq("member_id", created.id)
    .eq("event_id", event.id)
    .maybeSingle()
  const attendedAt = (row?.attended_at ?? row?.checked_in_at ?? new Date().toISOString()) as string
  return NextResponse.json({
    ok: true,
    event,
    passes: [await passFor(supabase, created, event, attendedAt, false)],
  })

  /** `known`: we found them ourselves, so the page can say "you're already on our list". */
  async function checkInExisting(memberId: string, known = false) {
    const { data: member } = await supabase
      .from("members")
      .select("id, first_name, last_name, email, birthdate")
      .eq("id", memberId)
      .maybeSingle()
    if (!member) return NextResponse.json({ error: "That didn't go through. Please try again." }, { status: 500 })
    const now = new Date().toISOString()
    const { error: insertError } = await supabase
      .from("attendance")
      .insert({ member_id: memberId, event_id: event!.id, checked_in_at: now, attended_at: now })
    const already = insertError?.code === "23505"
    if (insertError && !already) {
      console.error("returning guest insert error:", insertError.message)
      return NextResponse.json({ error: "That didn't go through. Please try again." }, { status: 500 })
    }
    if (!already) afterResponse(() => pushAttendanceToSheets(supabase, member as Member, event!.id))
    const { data: attendance } = await supabase
      .from("attendance")
      .select("attended_at, checked_in_at")
      .eq("member_id", memberId)
      .eq("event_id", event!.id)
      .maybeSingle()
    if (body.remember === true) await rememberPeople([memberId])
    const at = (attendance?.attended_at ?? attendance?.checked_in_at ?? now) as string
    return NextResponse.json({
      ok: true,
      event,
      known,
      passes: [await passFor(supabase, member as Member, event!, at, already)],
    })
  }
}
