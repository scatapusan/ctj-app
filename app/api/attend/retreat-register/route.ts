import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import { arrive, type Arrival } from "@/lib/arrive"
import { pushAttendanceToSheets, pushMemberToSheets, pushNewcomerToSheets } from "@/lib/attend-sheets"
import { CARDS, fileCard, findMember, type Filed } from "@/lib/file-card"
import { countInRoom, moreThanARoom } from "@/lib/full-room"
import { isTheirBirthday } from "@/lib/imported"
import { ageOn, arrivalStamp, longDay, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { numberProblem } from "@/lib/mobile"
import { isGuestEmail } from "@/lib/new-person"
import { removePhotos, toUploadedPhotoPath } from "@/lib/photos"
import { tooManyGuesses, wrongOnes } from "@/lib/pin-gate"
import { getPublicEvent, type PublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { clearThrottle } from "@/lib/throttle"
import type { Member, RetreatCategory } from "@/lib/types"
import { cleanMemberInput, isEmail, isUuid } from "@/lib/validate"

/**
 * Signing up for a retreat.
 *
 * POST   someone on file  { eventId, memberId, retreat, privacyConsent, guardianConsent?, walkIn? }
 *        someone new      { eventId, clientId, email?, member, ...the same }
 *        -> { memberId, firstName, known, attendedAt }
 * PATCH  { eventId, memberId, retreat }  change the answers of someone who's signed up -> { ok }
 *
 * `retreat` is what they answered for this one event: birthdate, category,
 * is_core, baby_photo_url, guardian_name, guardian_contact. None of it changes
 * who they are on file. `is_core` is what they chose to come as, never access.
 *
 * Signing up isn't coming: a leader marks people when they arrive. `walkIn` does
 * both at once, from a leader's phone. Signing up a second time changes the
 * first, for whoever knows the birthday.
 */

/** What someone new may tell us about themselves. The form is short on purpose. */
const FIELDS = ["first_name", "last_name", "nickname", "birthdate", "address", "contact_number"] as const

const TRY_AGAIN = "That didn't go through. Your answers are still here, so please try again."
const START_AGAIN = "Something's missing. Please start again."

type Body = Record<string, unknown>
/** What's in `retreat`, unchecked but for the birthday being text. */
type Input = Body & { birthdate: string }

interface Answers {
  /** By age. Core leaders have one too, so nobody is lost from the count of Youth and YA. */
  category: RetreatCategory
  is_core: boolean
  baby_photo_url: string | null
  guardian_name: string | null
  guardian_contact: string | null
}

type SignUp = Answers & { id: string; birthdate?: string | null }

/** `field` is the box on the form that it's about. */
const refuse = (error: string, status = 400, field?: "birthdate" | "email") => NextResponse.json({ error, field }, { status })

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "")

/** The answers as they were sent. Someone new may give their birthday with their name. */
function answersIn(body: Body): Input {
  const sent = { birthdate: (body.member as Body | undefined)?.birthdate, ...(body.retreat as Body | undefined) }
  return { ...sent, birthdate: text(sent.birthdate, 10) }
}

export async function POST(request: Request) {
  const tooMany = moreThanARoom(request, "retreat")
  if (tooMany) return tooMany

  const body = (await request.json().catch(() => ({}))) as Body
  const walkIn = body.walkIn === true
  if (!body.eventId) return refuse(START_AGAIN)
  if (walkIn) {
    // Anyone could otherwise mark themselves present from home.
    const guard = await requireRole("admin", "core")
    if (!guard.ok) {
      const { status } = guard.response
      if (status === 403) return refuse("You've been signed out. Sign in again from the door list.", 403)
      // The big screen came up in this browser after the form did. There's no box for a PIN here, and nothing they typed goes away.
      if (status === 401) return refuse("The big screen is open on this device, so your PIN is needed first. Open the door list in another tab, type it there, and tap again.", 401)
      return guard.response
    }
  }
  const event = await openRetreat(body.eventId, walkIn)
  if (event instanceof NextResponse) return event

  // Everyone is asked, not only new people: members brought over from the old
  // app never agreed to anything here, and this form takes a childhood photo
  // and a parent's number.
  if (body.privacyConsent !== true) return refuse("Please agree to the privacy policy first.")
  const input = answersIn(body)
  const age = ageOn(input.birthdate, event.day)
  // A thirteen-year-old's own yes isn't enough under the Data Privacy Act. Under
  // 12 is refused further on, with better advice than "check this box".
  if (age !== null && age >= 12 && age < 18 && body.guardianConsent !== true) {
    return refuse("Please confirm that your parent or guardian knows you're coming.")
  }

  const supabase = createRouteHandlerClient()
  try {
    let filed: Filed | NextResponse
    if (body.memberId) {
      const member = await findMember(supabase, "id", String(body.memberId))
      if (!member) return refuse("We couldn't find you. Please start again.", 404)
      filed = { member, how: "known" }
    } else {
      filed = await fileNewcomer(supabase, request, event, body, input, walkIn)
    }
    if (filed instanceof NextResponse) return filed

    const { member, how } = filed
    if (how !== "new") {
      const refused = await putOnList(supabase, request, event, member, input, walkIn)
      if (refused) return refused
      if (!member.privacy_consent_at) await saveConsent(supabase, member.id)
    }
    const arrival = walkIn ? await markHere(supabase, event, member.id) : null

    afterResponse(async () => {
      if (how === "new") await pushNewcomerToSheets(member)
      // Since they sent it the first time, a leader may have connected them.
      if (how === "again") await pushMemberToSheets(member)
      if (arrival && !arrival.already) await pushAttendanceToSheets(supabase, member, event.id, arrival.at)
    })
    return NextResponse.json({
      ok: true,
      memberId: member.id,
      firstName: member.first_name,
      /** They filled in the form for new people, and we had them already. */
      known: !body.memberId && how === "known",
      attendedAt: arrival?.at ?? null,
    })
  } catch (error) {
    console.error("retreat sign-up error:", error)
    return refuse(TRY_AGAIN, 500)
  }
}

export async function PATCH(request: Request) {
  const tooMany = moreThanARoom(request, "retreat")
  if (tooMany) return tooMany

  const body = (await request.json().catch(() => ({}))) as Body
  if (!body.eventId || !body.memberId) return refuse(START_AGAIN)
  const event = await openRetreat(body.eventId, false)
  if (event instanceof NextResponse) return event

  const supabase = createRouteHandlerClient()
  try {
    const memberId = String(body.memberId)
    const [member, signUp] = await Promise.all([findMember(supabase, "id", memberId), findSignUp(supabase, event.id, memberId)])
    if (!member || !signUp) return refuse("You're not signed up for this retreat anymore. Sign up again, or ask a leader.", 404)
    const refused = await changeSignUp(supabase, request, event, member, signUp, answersIn(body), false)
    return refused ?? NextResponse.json({ ok: true })
  } catch (error) {
    console.error("retreat change error:", error)
    return refuse(TRY_AGAIN, 500)
  }
}

/** The retreat, if it can still be signed up for. Otherwise a reply saying why not. */
async function openRetreat(eventId: unknown, walkIn: boolean): Promise<PublicEvent | NextResponse> {
  const event = await getPublicEvent(String(eventId))
  if (event === undefined) {
    return refuse("We couldn't load the retreat just now. Please tap again. If it still doesn't work, ask a leader for a new link.", 503)
  }
  if (!event) return refuse("We couldn't find that retreat. Ask a leader for the right link.", 404)
  if (event.mode !== "retreat") return refuse("This one isn't a retreat. Check in at the door instead.", 409)
  // A leader can still add someone afterwards; the public can't sign up for the past.
  if (!walkIn && event.day < manilaDay()) {
    return refuse(`${event.name} was on ${longDay(event.day)}. If you were there, tell your leader and they'll add you.`, 409)
  }
  return event
}

/**
 * The answers, or what's wrong with them. Ages count on the day of the retreat,
 * because that's when it matters who is a minor.
 *
 * What's on their sign-up already counts as answered. The form says that we have
 * a photo or a guardian, never which, so it can't send them back to us.
 */
function readAnswers(input: Input, event: PublicEvent, walkIn: boolean, onFile: SignUp | null): Answers | NextResponse {
  if (!input.birthdate) return refuse("Add your birthday.", 400, "birthdate")
  const age = ageOn(input.birthdate, event.day)
  if (age === null || age > 100) return refuse("Check your birthday.", 400, "birthdate")
  if (age < 12) return refuse("The retreat is for ages 12 and up. Please talk to a leader first. They can help you.", 400, "birthdate")

  const { category } = input
  if (category !== "youth" && category !== "ya") return refuse("Pick your group: Youth, YA / Singles or Core.")
  const isCore = input.is_core === true

  // Only a photo this app uploaded. It ends up on leaders' screens, and our own
  // server opens it for the download, so it can't be an address someone chose.
  const photo = toUploadedPhotoPath(input.baby_photo_url) ?? onFile?.baby_photo_url ?? null
  if (category === "ya" && !isCore && !photo && !walkIn) return refuse("YA / Singles need to add a baby or childhood photo.")

  const typedNumber = text(input.guardian_contact, 40)
  const problem = numberProblem(typedNumber)
  if (problem) return refuse(`Your parent or guardian's number: ${problem}`)
  const guardianName = text(input.guardian_name, 120) || onFile?.guardian_name || null
  const guardianNumber = typedNumber || onFile?.guardian_contact || null
  if (age < 18 && (!guardianName || !guardianNumber)) {
    return refuse("You'll be under 18 at the retreat, so add your parent or guardian's name and number.")
  }
  return { category, is_core: isCore, baby_photo_url: photo, guardian_name: guardianName, guardian_contact: guardianNumber }
}

/** Someone the form couldn't find. They may be on file all the same. */
async function fileNewcomer(
  supabase: SupabaseClient,
  request: Request,
  event: PublicEvent,
  body: Body,
  input: Input,
  walkIn: boolean,
): Promise<Filed | NextResponse> {
  if (!isUuid(body.clientId)) return refuse(START_AGAIN)
  const email = text(body.email, 300).toLowerCase()
  if (email && !isEmail(email)) return refuse("Check your email address.", 400, "email")
  const { values, problem } = cleanMemberInput({ ...(body.member as Body), birthdate: input.birthdate }, FIELDS)
  if (problem) return refuse(problem)
  if (!values.first_name || !values.last_name) return refuse("First and last name, please.")
  const answers = readAnswers(input, event, walkIn, null)
  if (answers instanceof NextResponse) return answers

  const tooMany = await countInRoom(supabase, request, CARDS)
  if (tooMany) return tooMany

  // With no number and no email of their own, their parent's number is all we
  // can find them by next time, so then it goes on their record as well.
  const foundByParent = !email && !values.contact_number
  const filed = await fileCard(
    supabase,
    {
      clientId: body.clientId,
      email,
      values: {
        ...values,
        emergency_contact_name: foundByParent ? answers.guardian_name : null,
        emergency_contact_number: foundByParent ? answers.guardian_contact : null,
      },
      guardianNumber: answers.guardian_contact,
    },
    { p_event_id: event.id, p_status: "registered", p_retreat: answers },
  )
  if (!filed) {
    return refuse(
      "Someone on our list already uses this email. If that's you, go back and type it there. If not, leave this empty or use another one.",
      409,
      "email",
    )
  }
  if (filed.how === "new") await saveBirthdate(supabase, event.id, filed.member.id, input.birthdate)
  return filed
}

async function findSignUp(supabase: SupabaseClient, eventId: string, memberId: string): Promise<SignUp | null> {
  const { data, error } = await supabase
    .from("attendance")
    // "*" so the birthday they signed up with comes along once its column exists.
    .select("*")
    .eq("member_id", memberId)
    .eq("event_id", eventId)
    .maybeSingle<SignUp>()
  if (error) throw new Error(error.message)
  return data
}

/** Sign up someone on file, or change their answers if they were signed up already. Returns a refusal, or null. */
async function putOnList(
  supabase: SupabaseClient,
  request: Request,
  event: PublicEvent,
  member: Member,
  input: Input,
  walkIn: boolean,
): Promise<NextResponse | null> {
  const signUp = await findSignUp(supabase, event.id, member.id)
  if (signUp) return changeSignUp(supabase, request, event, member, signUp, input, walkIn)

  const answers = readAnswers(input, event, walkIn, null)
  if (answers instanceof NextResponse) return answers
  const { error } = await supabase
    .from("attendance")
    .insert({ member_id: member.id, event_id: event.id, status: "registered", ...answers })
  if (error?.code === "23505") {
    // Signed up from another phone in this same moment, so now there's something to change.
    const theirs = await findSignUp(supabase, event.id, member.id)
    if (theirs) return changeSignUp(supabase, request, event, member, theirs, input, walkIn)
  }
  if (error) throw new Error(error.message)

  await saveBirthdate(supabase, event.id, member.id, input.birthdate)
  return null
}

/** Change what's on a sign-up. Never whether they came. Returns a refusal, or null. */
async function changeSignUp(
  supabase: SupabaseClient,
  request: Request,
  event: PublicEvent,
  member: Member,
  signUp: SignUp,
  input: Input,
  walkIn: boolean,
): Promise<NextResponse | null> {
  const answers = readAnswers(input, event, walkIn, signUp)
  if (answers instanceof NextResponse) return answers
  // A leader with them at the door is who they'd be told to ask.
  const refused = walkIn ? null : await checkBirthday(supabase, request, member, signUp, input.birthdate)
  if (refused) return refused

  const { error } = await supabase.from("attendance").update(answers).eq("id", signUp.id)
  if (error) throw new Error(error.message)
  await saveBirthdate(supabase, event.id, member.id, input.birthdate)

  // A photo they've swapped out shouldn't stay behind with nothing pointing at it.
  const oldPhoto = signUp.baby_photo_url
  if (oldPhoto && oldPhoto !== answers.baby_photo_url) await removePhotos(supabase, [oldPhoto])

  // Nor should the number they've just corrected. For someone with nothing of
  // their own it's also on their record, and it's what will find them next time.
  // They've proven the birthday, and it took the old number to get here.
  const oldNumber = signUp.guardian_contact
  const foundByParent = isGuestEmail(member.email) && !member.contact_number
  if (foundByParent && oldNumber !== answers.guardian_contact && member.emergency_contact_number === oldNumber) {
    const { error: recordError } = await supabase
      .from("members")
      .update({ emergency_contact_name: answers.guardian_name, emergency_contact_number: answers.guardian_contact })
      .eq("id", member.id)
    if (recordError) throw new Error(recordError.message)
  }
  return null
}

/**
 * Knowing someone's email isn't enough to change who we call if they get hurt.
 * It takes their birthday too: the one on file, or the one they signed up with.
 * A year has only 365 of them, so guesses are limited.
 */
async function checkBirthday(
  supabase: SupabaseClient,
  request: Request,
  member: Member,
  signUp: SignUp,
  typed: string,
): Promise<NextResponse | null> {
  const person = { scope: "retreat-birthday", id: member.id, limit: 6, windowSeconds: 60 * 60 }
  const address = "retreat-birthday-ip"
  const refused = await tooManyGuesses(supabase, request, { person: [person], address })
  if (refused) return refused

  const signedUpWith = signUp.birthdate?.slice(0, 10)
  const right =
    typed === signedUpWith ||
    (member.birthdate ? isTheirBirthday(typed, { ...member, birthdate: member.birthdate }) : !signedUpWith)
  if (right) {
    await clearThrottle(supabase, person)
    return null
  }
  await countInRoom(supabase, request, wrongOnes(address))
  return refuse("That birthday doesn't match what we have. Check it, or ask a leader to change this for you.", 403, "birthdate")
}

/**
 * Keep the birthday they gave with the sign-up. Their record may have none, and
 * leaders have to know on the day who is a minor. Quietly does nothing until
 * the column exists.
 */
async function saveBirthdate(supabase: SupabaseClient, eventId: string, memberId: string, birthdate: string) {
  const { error } = await supabase.from("attendance").update({ birthdate }).eq("member_id", memberId).eq("event_id", eventId)
  if (error && !isMissing(error)) console.error("retreat birthdate error:", error.message)
}

/** Members brought over from the old app have never agreed to anything until now. */
async function saveConsent(supabase: SupabaseClient, memberId: string) {
  const { error } = await supabase.from("members").update({ privacy_consent_at: new Date().toISOString() }).eq("id", memberId)
  if (error) console.error("retreat consent error:", error.message)
}

/**
 * A walk-in is here already. Added to a retreat that's over, they came on that
 * day and not today, and nobody signs up after they've arrived.
 */
async function markHere(supabase: SupabaseClient, event: PublicEvent, memberId: string): Promise<Arrival> {
  const arrival = await arrive(supabase, { eventId: event.id, memberId, at: arrivalStamp(event.day, event.startTime) })
  const { error } = await supabase
    .from("attendance")
    .update({ checked_in_at: arrival.at })
    .eq("id", arrival.attendanceId)
    .gt("checked_in_at", arrival.at)
  if (error) throw new Error(error.message)
  return arrival
}
