import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { afterResponse } from "@/lib/after-response"
import type { FindBy } from "@/lib/api-types"
import { arrive } from "@/lib/arrive"
import { pushAttendanceToSheets, pushRegistrationToSheets } from "@/lib/attend-sheets"
import { openForCheckIn, passFor } from "@/lib/check-in"
import { CARDS, fileCard, type Card } from "@/lib/file-card"
import { countInRoom } from "@/lib/full-room"
import { treatAsMinor } from "@/lib/insights"
import { isMissing } from "@/lib/migrated"
import { numberKeys, shareNumber } from "@/lib/mobile"
import { saveInvitedBy } from "@/lib/new-person"
import { noteOwnMarks } from "@/lib/own-marks"
import { rememberPeople } from "@/lib/people-cookie"
import { newPinProblem } from "@/lib/pin"
import { toUploadedPhotoPath } from "@/lib/photos"
import type { PublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isEmail, isUuid } from "@/lib/validate"

/**
 * "I'm new here." One short card for everyone new, and they're checked in.
 *
 * A fourteen-year-old at the door is only asked what can't wait. Everything else
 * is for their own page, later.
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
  // A thirteen-year-old's own yes isn't enough under the Data Privacy Act.
  if (treatAsMinor(values.birthdate as string | null) && body.guardianConsent !== true) {
    return NextResponse.json({ error: "Please confirm that your parent or guardian knows you're joining." }, { status: 400 })
  }
  if (body.pin !== undefined && body.pin !== "") {
    const pinProblem = newPinProblem(body.pin)
    if (pinProblem) return NextResponse.json({ error: pinProblem, field: "pin" }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const refused = await countInRoom(supabase, request, CARDS)
  if (refused) return refused

  const event = await openForCheckIn(body.eventId)
  if (event instanceof NextResponse) return event

  try {
    const card = {
      clientId: body.clientId,
      email,
      values,
      guardianNumber: values.emergency_contact_number as string | null,
      extras: {
        photo_url: toUploadedPhotoPath(body.photo),
        ...(typeof body.pin === "string" && body.pin ? { pin: body.pin } : {}),
      },
    }
    return await signIn(supabase, event, card, body)
  } catch (error) {
    console.error("register error:", error)
    return NextResponse.json({ error: "That didn't go through. Your answers are still here, so please try again." }, { status: 500 })
  }
}

/** Find them or add them, and mark them as here. Throws when the database doesn't answer. */
async function signIn(supabase: SupabaseClient, event: PublicEvent, card: Card, body: Record<string, unknown>): Promise<NextResponse> {
  const filed = await fileCard(supabase, card, { p_event_id: event.id })
  if (!filed) return emailTaken()
  const { member, how } = filed
  if (how === "again") return checkedIn(member, { firstTime: true })
  if (how === "known") {
    const reply = await checkedIn(member, { known: true, findBy: findsThem(member, card) })
    await keepWithTonight(supabase, event.id, member, card.values)
    return reply
  }
  await saveInvitedBy(supabase, member.id, typeof body.invitedBy === "string" ? body.invitedBy.trim() : null)
  afterResponse(() => pushRegistrationToSheets(supabase, member, event.id))
  return checkedIn(member, { firstTime: true, onSheet: true })

  /** `known`: we found them ourselves, so the page can say "you're on our list already". */
  async function checkedIn(
    member: Member,
    {
      known = false,
      findBy = null,
      firstTime = false,
      onSheet = false,
    }: { known?: boolean; findBy?: FindBy; firstTime?: boolean; onSheet?: boolean },
  ): Promise<NextResponse> {
    const { at, already } = await arrive(supabase, { eventId: event.id, memberId: member.id, at: new Date().toISOString() })
    // The database has put a first-timer on the list along with their card, so for them it's always "already".
    if ((!already || firstTime) && event.doorsOpen) await noteOwnMarks(event.id, [{ memberId: member.id, at }])
    if (!onSheet && !already) afterResponse(() => pushAttendanceToSheets(supabase, member, event.id))
    if (body.remember === true) await rememberPeople([member.id])
    // Someone this card has only just added isn't "in already", whichever try it was.
    const pass = await passFor(supabase, member, event, { at, already: already && !firstTime, firstTime })
    return NextResponse.json({ ok: true, event, known, findBy, passes: [pass] })
  }
}

/**
 * "Next time just type your number" is only true of a number that's on their
 * record. We found them by their name and birthday, and a new number isn't kept.
 */
function findsThem(member: Member, { email, values, guardianNumber }: Card): FindBy {
  const onFile = [...numberKeys(member.contact_number), ...numberKeys(member.emergency_contact_number)]
  if (shareNumber(numberKeys(values.contact_number as string | null), onFile)) return "number"
  if (email && email === member.email) return "email"
  return shareNumber(numberKeys(guardianNumber), onFile) ? "guardian" : null
}

const emailTaken = () =>
  NextResponse.json(
    { error: "Someone's already using that email. Go back and check in with it, or use another.", field: "email" },
    { status: 409 },
  )

/**
 * Their guardian and birthday, when the record has none. Kept with tonight's
 * attendance, not on the record: a birthday is what opens someone's page, so a
 * stranger mustn't be able to fill one in. Agreeing to the privacy policy is
 * theirs to give, and goes on the record.
 */
async function keepWithTonight(supabase: SupabaseClient, eventId: string, member: Member, values: Record<string, unknown>) {
  const row = () => supabase.from("attendance")
  const guardian = !member.emergency_contact_number && values.emergency_contact_number
  const results = await Promise.all([
    guardian
      ? row()
          .update({ guardian_name: values.emergency_contact_name, guardian_contact: values.emergency_contact_number })
          .eq("event_id", eventId)
          .eq("member_id", member.id)
          .is("guardian_contact", null)
      : null,
    !member.birthdate && values.birthdate
      ? row().update({ birthdate: values.birthdate }).eq("event_id", eventId).eq("member_id", member.id)
      : null,
    member.privacy_consent_at
      ? null
      : supabase
          .from("members")
          .update({ privacy_consent_at: new Date().toISOString() })
          .eq("id", member.id)
          .is("privacy_consent_at", null),
  ])
  for (const result of results) {
    if (result?.error && !isMissing(result.error)) console.error("known person's answers error:", result.error.message)
  }
}
