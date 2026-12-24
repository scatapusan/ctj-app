import { NextResponse } from "next/server"
import { isTheirBirthday } from "@/lib/imported"
import { mobileKey } from "@/lib/mobile"
import { newPinProblem, UNSET_PIN } from "@/lib/pin"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { clearThrottle, throttle, tooMany } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

/**
 * Choosing a PIN for the first time.
 *
 * About four in five members never picked one, and nobody told them they had
 * "1234". That used to open their whole profile to anyone with their email.
 * Now it opens nothing, and this is how they get their own: confirm what is
 * already on file, then choose.
 *
 * Birthday and the last four digits of their mobile, whichever we have, and all
 * of it has to match. A few tries an hour, counted per person. When nothing is
 * on file, or it's a leader's account, a leader has to do it in person.
 *
 * POST { memberId }                                   -> { needed, asks, askLeader }
 * POST { memberId, birthdate?, mobileLast4?, newPin } -> { ok }
 */
const NO_MATCH = "That doesn't match what we have. Check it, or ask a leader to help."

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(body.memberId)) return NextResponse.json({ error: "Please start again." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data: member, error } = await supabase
    .from("members")
    .select("id, pin, birthdate, contact_number, is_admin, is_youth_ya_core, created_at, privacy_consent_at")
    .eq("id", body.memberId)
    .maybeSingle()
  if (error) {
    console.error("pin setup read error:", error.message)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  }
  if (!member) return NextResponse.json({ error: "Please start again." }, { status: 404 })

  const needed = member.pin === UNSET_PIN
  const mobile = mobileKey(member.contact_number as string | null)
  const leader = Boolean(member.is_admin || member.is_youth_ya_core)
  const asks = leader ? [] : [member.birthdate ? "birthdate" : null, mobile ? "mobile" : null].filter(Boolean)

  if (body.newPin === undefined) {
    return NextResponse.json({ needed, asks: needed ? asks : [], askLeader: needed && asks.length === 0 })
  }

  if (!needed) return NextResponse.json({ error: "You already have a PIN." }, { status: 409 })
  if (asks.length === 0) return NextResponse.json({ error: "Please ask a leader to set your PIN." }, { status: 403 })
  const problem = newPinProblem(body.newPin)
  if (problem) return NextResponse.json({ error: problem, field: "newPin" }, { status: 400 })

  const rule = { scope: "pin-setup", id: member.id as string, limit: 5, windowSeconds: 60 * 60 }
  const allowed = await throttle(supabase, rule)
  if (!allowed.ok) return tooMany(allowed)

  const birthdayOk =
    !member.birthdate ||
    isTheirBirthday(body.birthdate, {
      birthdate: member.birthdate as string,
      created_at: member.created_at as string,
      privacy_consent_at: member.privacy_consent_at as string | null,
    })
  const mobileOk = !mobile || body.mobileLast4 === mobile.slice(-4)
  if (!birthdayOk || !mobileOk) return NextResponse.json({ error: NO_MATCH }, { status: 403 })

  // Only if it's still unset: two people can't both claim it.
  const { data: saved, error: saveError } = await supabase
    .from("members")
    .update({
      pin: body.newPin,
      // They've just told us their birthday. If ours came from the old app a day
      // early, this puts it right, and either way it is now confirmed.
      ...(member.birthdate ? { birthdate: body.birthdate, updated_at: new Date().toISOString() } : {}),
    })
    .eq("id", member.id)
    .eq("pin", UNSET_PIN)
    .select("id")
    .maybeSingle()
  if (saveError) {
    console.error("pin setup save error:", saveError.message)
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  }
  if (!saved) return NextResponse.json({ error: "You already have a PIN." }, { status: 409 })
  await clearThrottle(supabase, rule)
  return NextResponse.json({ ok: true })
}
