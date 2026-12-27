import { NextResponse } from "next/server"
import { readSession } from "@/lib/admin-session"
import { countInRoom, moreThanARoom } from "@/lib/full-room"
import { isTheirBirthday } from "@/lib/imported"
import { canSendMail } from "@/lib/mail"
import { mobileKey, mobileKeys } from "@/lib/mobile"
import { newPinProblem, UNSET_PIN } from "@/lib/pin"
import { tooManyGuesses, wrongOnes } from "@/lib/pin-gate"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { clearThrottle } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

/**
 * Choosing a PIN for the first time.
 *
 * About four in five members never picked one, and nobody told them they had
 * "1234". That used to open their whole profile to anyone with their email.
 * Now it opens nothing, and this is how they get their own: confirm two things
 * we have on file, then choose.
 *
 * Their birthday, and the last four digits of their number, or of their
 * parent's when they have none. One is never enough: a number is also what
 * people look each other up with, and friends know each other's birthdays.
 * Without both on file, and for a leader's account, an admin does it in person.
 *
 * POST { memberId, mobile? }                        -> { needed, asks, askLeader }
 *      `mobile` is what they've just found themselves with. When it's the very
 *      number we'd ask about, `asks` leaves it out. `inConsole` comes along for
 *      a leader who is signed in here: they can choose one over there
 * POST { memberId, birthdate, mobileLast4, newPin } -> { ok }
 */
const NO_MATCH = "That doesn't match what we have. Check it, or ask a leader to help."

interface MemberRow {
  id: string
  pin: string
  birthdate: string | null
  contact_number: string | null
  emergency_contact_number: string | null
  is_admin: boolean
  is_youth_ya_core: boolean
  created_at: string
  privacy_consent_at: string | null
}

/** What they have to know. Null when we don't have two things to ask. */
function proofOf(member: MemberRow) {
  // A leader's PIN opens the console.
  if (!member.birthdate || member.is_admin || member.is_youth_ya_core) return null
  const birthday = { birthdate: member.birthdate, created_at: member.created_at, privacy_consent_at: member.privacy_consent_at }
  const own = mobileKeys(member.contact_number)
  if (own.length > 0) return { birthday, ask: "mobile", numbers: own }
  const guardian = mobileKeys(member.emergency_contact_number)
  return guardian.length > 0 ? { birthday, ask: "guardianMobile", numbers: guardian } : null
}

export async function POST(request: Request) {
  // Also too few to find out a number by trying them all.
  const tooMany = moreThanARoom(request, "pin-setup")
  if (tooMany) return tooMany

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(body.memberId)) return NextResponse.json({ error: "Please start again." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data: member, error } = await supabase
    .from("members")
    .select("id, pin, birthdate, contact_number, emergency_contact_number, is_admin, is_youth_ya_core, created_at, privacy_consent_at")
    .eq("id", body.memberId)
    .maybeSingle<MemberRow>()
  if (error) {
    console.error("pin setup read error:", error.message)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  }
  if (!member) return NextResponse.json({ error: "Please start again." }, { status: 404 })

  const needed = member.pin === UNSET_PIN
  const proof = needed ? proofOf(member) : null

  if (body.newPin === undefined) {
    const typed = mobileKey(typeof body.mobile === "string" ? body.mobile : null)
    const justTyped = proof !== null && typed !== null && proof.numbers.includes(typed)
    const asks = !proof ? [] : justTyped ? ["birthdate"] : ["birthdate", proof.ask]
    const inConsole = needed && (await readSession())?.memberId === member.id
    const askLeader = needed && !proof
    // Said to everyone who has to ask a leader, so it doesn't tell who is one.
    return NextResponse.json({ needed, asks, askLeader, ...(askLeader && canSendMail() && { codes: true }), ...(inConsole && { inConsole }) })
  }

  if (!needed) return NextResponse.json({ error: "You already have a PIN." }, { status: 409 })
  if (!proof) return NextResponse.json({ error: "Tell a leader, and an admin will set your first PIN." }, { status: 403 })
  const problem = newPinProblem(body.newPin)
  if (problem) return NextResponse.json({ error: problem, field: "newPin" }, { status: 400 })

  const person = { scope: "pin-setup", id: member.id, limit: 5, windowSeconds: 60 * 60 }
  const address = "pin-setup-ip"
  const refused = await tooManyGuesses(supabase, request, { person: [person], address })
  if (refused) return refused

  if (!isTheirBirthday(body.birthdate, proof.birthday) || !proof.numbers.some((number) => number.slice(-4) === body.mobileLast4)) {
    await countInRoom(supabase, request, wrongOnes(address))
    return NextResponse.json({ error: NO_MATCH }, { status: 403 })
  }

  // Only if it's still unset: two people can't both claim it. And not for someone
  // who was made a leader this very second: theirs opens the console.
  const { data: saved, error: saveError } = await supabase
    .from("members")
    .update({
      pin: body.newPin,
      // They've just told us their birthday. If ours came from the old app a day
      // early, this puts it right, and either way it is now confirmed.
      birthdate: body.birthdate,
      updated_at: new Date().toISOString(),
    })
    .eq("id", member.id)
    .eq("pin", UNSET_PIN)
    .eq("is_admin", false)
    .eq("is_youth_ya_core", false)
    .select("id")
    .maybeSingle()
  if (saveError) {
    console.error("pin setup save error:", saveError.message)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  }
  if (!saved) return NextResponse.json({ error: "You already have a PIN." }, { status: 409 })
  await clearThrottle(supabase, person)
  return NextResponse.json({ ok: true })
}
