import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import { pushAttendanceToSheets, pushMemberToSheets, pushRegistrationToSheets } from "@/lib/attend-sheets"
import { isTheirBirthday } from "@/lib/imported"
import { ageOn, longDay, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { removePhotos, toUploadedPhotoPath } from "@/lib/photos"
import { getPublicEvent, type PublicEvent } from "@/lib/public-events"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { peekThrottle, throttle, tooMany } from "@/lib/throttle"
import type { Member } from "@/lib/types"
import { cleanMemberInput, isEmail } from "@/lib/validate"

// Retreat registration. Default is PRE-registration (status='registered' —
// NOT a check-in); `walkIn: true` is the day-of path and inserts directly as
// 'attended'. Walk-ins are opened from the leader console, so that one needs a
// leader's sign-in: anyone could otherwise mark themselves present from home.
//
// Two shapes, both rate-limited:
//   * New person:      { eventId, email, member: {...}, retreat: {...}, privacyConsent, guardianConsent?, walkIn? }
//   * Existing member: { eventId, memberId, retreat: {...}, privacyConsent, guardianConsent?, walkIn? }
//     (attendance row only — no member-profile writes without a PIN, except the
//     date they first agreed to the privacy policy)
//
// `retreat` carries the event-scoped answers; validation rules:
//   * birthdate is REQUIRED for new people (category depends on it)
//   * category must be 'youth' or 'ya' (the age bracket — 'core' is NOT a
//     category; it's the separate is_core flag below)
//   * is_core: self-declared registration label, stored on the ATTENDANCE row
//     only. It is prefilled client-side from the roster but the registrant's
//     choice wins (the roster is stale); admins correct mistakes in the
//     console. It NEVER writes members.is_youth_ya_core or any privilege.
//   * category 'ya' (and not core) -> baby_photo_url REQUIRED. Core registrants
//     MAY send one (they join the game) but are never blocked for lacking it.
//   * age under 18   -> guardian name + contact REQUIRED, and guardianConsent:
//     a thirteen-year-old's own tick isn't enough under the Data Privacy Act
//   * ages are counted on the day of the RETREAT, not the day of signing up:
//     that is the day it matters whether someone is a minor

// Fields a PUBLIC registrant may set (subset of the main registration form —
// the retreat form is deliberately short). Privilege flags are excluded here
// AND in the RPC.
const ALLOWED_MEMBER_FIELDS = [
  "first_name", "last_name", "nickname", "birthdate", "address", "contact_number",
] as const

/** From one address. "Mag-sign up na!" from the stage sends a whole hall here on one Wi-Fi. */
const PER_MINUTE = 60

/** The retreat, if it can still be signed up for. Otherwise a reply saying why not. */
async function openRetreat(eventId: string, walkIn: boolean): Promise<PublicEvent | NextResponse> {
  const refuse = (error: string, status = 409) => NextResponse.json({ error }, { status })
  const event = await getPublicEvent(eventId)
  if (!event) return refuse("We couldn't find that retreat. Ask a leader for the right link.", 404)
  if (event.mode !== "retreat") return refuse("This one isn't a retreat. Check in at the door instead.")
  // A leader can still add someone afterwards; the public can't sign up for the past.
  if (!walkIn && event.day < manilaDay()) return refuse(`Sign-ups are over. ${event.name} was on ${longDay(event.day)}.`)
  return event
}

/**
 * Keep the birthday given on the form with the registration. For someone
 * already on file it used to be asked for and then thrown away, so if their
 * profile had none, nobody could tell on the day whether they were a minor.
 * Quietly does nothing until the column exists.
 */
async function saveBirthdate(supabase: SupabaseClient, memberId: string, eventId: string, birthdate: string) {
  const { error } = await supabase
    .from("attendance")
    .update({ birthdate })
    .eq("member_id", memberId)
    .eq("event_id", eventId)
  if (error && !isMissing(error)) console.error("retreat birthdate error:", error.message)
}

interface RetreatMeta {
  category: string
  /** Self-declared Core label — attendance-row data, never a member privilege. */
  is_core: boolean
  baby_photo_url: string | null
  guardian_name: string | null
  guardian_contact: string | null
}

/**
 * Validate the retreat block against the birthdate. Returns meta or an error string.
 *
 * `existingPhoto` is the photo path already on the row, read from the database
 * rather than sent by the caller. It is kept separate from `input` on purpose:
 * a client-supplied photo value has to survive toUploadedPhotoPath(), whereas
 * a value already stored is trusted as-is so an update never silently discards
 * a photo the registrant was never shown.
 */
function validateRetreat(
  input: Record<string, unknown>,
  birthdate: string,
  eventDay: string,
  existingPhoto: string | null = null,
): RetreatMeta | string {
  const age = ageOn(birthdate, eventDay)
  if (age === null) return "Please enter a valid birthday."
  if (age < 12) return "The retreat is for ages 12 and up — please ask a leader to help you register."
  if (age > 100) return "Please enter a valid birthday."

  // The age bracket. 'core' is deliberately NOT accepted here — Core rides on
  // the is_core flag so the bracket dimension is never lost.
  const category = typeof input.category === "string" ? input.category : ""
  if (category !== "youth" && category !== "ya") return "Please choose your category."

  const isCore = input.is_core === true

  // Anything that is not a path our own upload route minted is dropped, not
  // stored: this value is later rendered as an <img src> on admin screens and
  // fetched server-side when the baby-photo archive is built.
  const babyPhotoUrl = toUploadedPhotoPath(input.baby_photo_url) ?? existingPhoto
  // The baby photo is required for YA. Core registrants get the same picker
  // (optional) — whatever they upload is stored either way, just not enforced.
  if (category === "ya" && !isCore && !babyPhotoUrl) {
    return "YA/Singles registration needs a baby or childhood photo."
  }

  const guardianName = typeof input.guardian_name === "string" ? input.guardian_name.trim() : ""
  const guardianContact = typeof input.guardian_contact === "string" ? input.guardian_contact.trim() : ""
  if (age < 18 && (!guardianName || !guardianContact)) {
    return "For participants under 18 we need a parent/guardian name and contact number."
  }

  return {
    category,
    is_core: isCore,
    baby_photo_url: babyPhotoUrl,
    guardian_name: guardianName || null,
    guardian_contact: guardianContact || null,
  }
}

// Fix an EXISTING registration (the "update my details" path on /retreat).
// Same trust level as registering — knowing the email is what gets you here,
// exactly as it does for creating the row — and strictly attendance-scoped:
//   * status / attended_at are NEVER touched, so this cannot un-attend anyone
//     or mark anyone attended early.
//   * the member record is never written (no privilege can be granted).
// Omitted fields are KEPT, not cleared: the form deliberately never receives
// the existing guardian details or photo path (lookup withholds them), so a
// blind overwrite would destroy data the registrant was never shown.
export async function PATCH(request: Request) {
  const ip = getClientIp(request)
  const rl = rateLimit(`retreat:${ip}`, PER_MINUTE, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    )
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const eventId = typeof body.eventId === "string" ? body.eventId : ""
  const memberId = typeof body.memberId === "string" ? body.memberId : ""
  const retreatInput = (body.retreat ?? {}) as Record<string, unknown>

  if (!eventId || !memberId) {
    return NextResponse.json({ error: "Missing event or member." }, { status: 400 })
  }

  const birthdate = typeof retreatInput.birthdate === "string" ? retreatInput.birthdate : ""
  if (!birthdate) return NextResponse.json({ error: "Birthday is required." }, { status: 400 })

  const event = await openRetreat(eventId, false)
  if (event instanceof NextResponse) return event

  const supabase = createRouteHandlerClient()

  const [{ data: existing, error: readError }, { data: member }] = await Promise.all([
    supabase
      .from("attendance")
      // "*" so the birthday they signed up with comes along once its column exists.
      .select("*")
      .eq("member_id", memberId)
      .eq("event_id", eventId)
      .maybeSingle(),
    supabase.from("members").select("birthdate, created_at, privacy_consent_at").eq("id", memberId).maybeSingle(),
  ])

  if (readError) {
    console.error("retreat registration read error:", readError.message)
    return NextResponse.json({ error: "Couldn't save your changes. Please try again." }, { status: 500 })
  }
  if (!existing) {
    return NextResponse.json({ error: "We couldn't find your registration." }, { status: 404 })
  }
  // The form asks for a birthday anyway, so use it: knowing someone's email
  // shouldn't be enough to change who we call if they get hurt.
  // A year has 365 birthdays, so wrong ones are counted per person.
  const wrong = { scope: "retreat-birthday", id: memberId, limit: 6, windowSeconds: 60 * 60 }
  const allowed = await peekThrottle(supabase, wrong)
  if (!allowed.ok) return tooMany(allowed)
  const matches = member?.birthdate
    ? isTheirBirthday(birthdate, member as { birthdate: string; created_at: string; privacy_consent_at: string | null })
    : !existing.birthdate || String(existing.birthdate).slice(0, 10) === birthdate
  if (!matches) {
    await throttle(supabase, wrong)
    return NextResponse.json(
      { error: "That birthday doesn't match what we have. Check it, or ask a leader to change this for you." },
      { status: 403 },
    )
  }

  // Merge before validating, so "already on file" satisfies the YA photo and
  // under-18 guardian rules without making them re-enter anything.
  const merged = {
    ...retreatInput,
    guardian_name: retreatInput.guardian_name || existing.guardian_name,
    guardian_contact: retreatInput.guardian_contact || existing.guardian_contact,
  }

  // The photo on file is passed separately rather than merged in, so the
  // caller's value is always the one that has to prove it is a real upload.
  const meta = validateRetreat(
    merged,
    birthdate,
    event.day,
    (existing.baby_photo_url as string | null) ?? null,
  )
  if (typeof meta === "string") return NextResponse.json({ error: meta }, { status: 400 })

  const { error } = await supabase
    .from("attendance")
    .update({
      category: meta.category,
      is_core: meta.is_core,
      baby_photo_url: meta.baby_photo_url,
      guardian_name: meta.guardian_name,
      guardian_contact: meta.guardian_contact,
    })
    .eq("id", existing.id)

  if (error) {
    console.error("retreat registration update error:", error)
    return NextResponse.json({ error: "Couldn't save your changes. Please try again." }, { status: 500 })
  }
  await saveBirthdate(supabase, memberId, eventId, birthdate)
  // A photo they've swapped out shouldn't stay behind with nothing pointing at it.
  const oldPhoto = existing.baby_photo_url as string | null
  if (oldPhoto && oldPhoto !== meta.baby_photo_url) await removePhotos(supabase, [oldPhoto])

  return NextResponse.json({ ok: true })
}

export async function POST(request: Request) {
  const ip = getClientIp(request)
  const rl = rateLimit(`retreat:${ip}`, PER_MINUTE, 60_000)
  if (!rl.ok) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfter) } },
    )
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const eventId = typeof body.eventId === "string" ? body.eventId : ""
  const memberId = typeof body.memberId === "string" ? body.memberId : ""
  const retreatInput = (body.retreat ?? {}) as Record<string, unknown>
  const walkIn = body.walkIn === true
  const status = walkIn ? "attended" : "registered"

  if (!eventId) return NextResponse.json({ error: "Missing event." }, { status: 400 })
  if (walkIn) {
    const guard = await requireRole("admin", "core")
    if (!guard.ok) {
      return NextResponse.json({ error: "Walk-ins are added by a leader. Ask one to open this for you." }, { status: 403 })
    }
  }
  const event = await openRetreat(eventId, walkIn)
  if (event instanceof NextResponse) return event

  const supabase = createRouteHandlerClient()

  // Everyone is asked, not only new people: members brought over from the old
  // app never agreed to anything here, and this form takes a childhood photo
  // and a parent's number.
  if (body.privacyConsent !== true) {
    return NextResponse.json({ error: "Privacy consent is required." }, { status: 400 })
  }
  const newcomer = (body.member ?? {}) as Record<string, unknown>
  const typedBirthday = memberId ? retreatInput.birthdate : newcomer.birthdate
  const ageThen = ageOn(typeof typedBirthday === "string" ? typedBirthday : null, event.day)
  // Under 12 is refused further on, with better advice than "tick this".
  if (ageThen !== null && ageThen >= 12 && ageThen < 18 && body.guardianConsent !== true) {
    return NextResponse.json({ error: "Please confirm that your parent or guardian knows you're coming." }, { status: 400 })
  }

  // ---- Existing member: attendance row only -------------------------------
  if (memberId) {
    const birthdate = typeof retreatInput.birthdate === "string" ? retreatInput.birthdate : ""
    if (!birthdate) return NextResponse.json({ error: "Birthday is required." }, { status: 400 })
    const meta = validateRetreat(retreatInput, birthdate, event.day)
    if (typeof meta === "string") return NextResponse.json({ error: meta }, { status: 400 })

    const { data: member } = await supabase
      .from("members")
      .select("id, first_name, last_name, email")
      .eq("id", memberId)
      .maybeSingle()
    if (!member) return NextResponse.json({ error: "Member not found." }, { status: 404 })

    const { error } = await supabase.from("attendance").insert({
      member_id: memberId,
      event_id: eventId,
      status,
      attended_at: walkIn ? new Date().toISOString() : null,
      // What they chose on the form (roster only prefills client-side — it is
      // stale and under-reports). Attendance-row label ONLY: nothing here ever
      // writes members.is_youth_ya_core / is_admin.
      is_core: meta.is_core,
      category: meta.category,
      baby_photo_url: meta.baby_photo_url,
      guardian_name: meta.guardian_name,
      guardian_contact: meta.guardian_contact,
    })

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "You're already registered for this event.", code: "ALREADY_REGISTERED" }, { status: 409 })
      }
      console.error("retreat register (existing) error:", error)
      return NextResponse.json({ error: "Failed to register. Please try again." }, { status: 500 })
    }

    await saveBirthdate(supabase, memberId, eventId, birthdate)
    await supabase
      .from("members")
      .update({ privacy_consent_at: new Date().toISOString() })
      .eq("id", memberId)
      .is("privacy_consent_at", null)
    // Walk-ins actually attended — push the attendance line (never throws).
    if (walkIn) afterResponse(() => pushAttendanceToSheets(supabase, member, eventId))

    return NextResponse.json({ ok: true, memberId, firstName: member.first_name })
  }

  // ---- New person: member + attendance via the atomic RPC -----------------
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  if (!isEmail(email)) return NextResponse.json({ error: "A valid email is required." }, { status: 400 })
  const { values, problem } = cleanMemberInput(newcomer, ALLOWED_MEMBER_FIELDS)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!values.first_name || !values.last_name) {
    return NextResponse.json({ error: "First and last name are required." }, { status: 400 })
  }
  const birthdate = typeof newcomer.birthdate === "string" ? newcomer.birthdate : ""
  if (!birthdate) return NextResponse.json({ error: "Birthday is required." }, { status: 400 })
  const meta = validateRetreat({ ...retreatInput, birthdate }, birthdate, event.day)
  if (typeof meta === "string") return NextResponse.json({ error: meta }, { status: 400 })

  const member: Record<string, unknown> = { ...values, email }

  const { data, error } = await supabase.rpc("register_and_checkin", {
    p_member: member,
    p_event_id: eventId,
    p_status: status,
    p_retreat: meta,
  })

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "This email is already registered. Go back and enter it to pre-register." },
        { status: 409 },
      )
    }
    console.error("retreat pre-register (new) error:", error)
    return NextResponse.json({ error: "Failed to register. Please try again." }, { status: 500 })
  }

  const created = (Array.isArray(data) ? data[0] : data) as Member

  if (meta.is_core) {
    // Backstop for the RPC-migration window: the pre-migration
    // register_and_checkin ignores p_retreat.is_core, so set the flag on the
    // attendance row it just created. Once the widened RPC is live this is a
    // no-op write (the row is already true). Attendance only — never members.
    const { error: coreError } = await supabase
      .from("attendance")
      .update({ is_core: true })
      .eq("member_id", created.id)
      .eq("event_id", eventId)
    if (coreError) console.error("retreat core label backstop error:", coreError)
  }

  await saveBirthdate(supabase, created.id, eventId, birthdate)
  // Walk-ins attended for real: member + attendance lines. A pre-registration
  // copies the member only, so the sheet's attendance tab stays true.
  afterResponse(() =>
    walkIn ? pushRegistrationToSheets(supabase, created, eventId) : pushMemberToSheets(created),
  )

  return NextResponse.json({ ok: true, memberId: created.id, firstName: created.first_name })
}
