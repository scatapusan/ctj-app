import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { checkPin } from "@/lib/pin-server"
import { getClientIp } from "@/lib/rate-limit"
import { clearThrottle, peekThrottle, throttle, tooMany } from "@/lib/throttle"

/** The code the profile screens watch for to offer "choose your PIN". */
export const PIN_NOT_SET = "PIN_NOT_SET"

type Limit = Parameters<typeof throttle>[1]

/**
 * Whether someone has had too many goes at guessing a PIN or a birthday.
 * Returns the refusal, or null when they may try.
 *
 * Every try counts against the person before it's checked, so a hundred sent at
 * once are stopped too. Clear that count when they get it right. Against the
 * address, count only the wrong ones, afterwards: a whole room shares the
 * church Wi-Fi, and everyone getting it right must never lock out the next one.
 */
export async function tooManyGuesses(
  supabase: SupabaseClient,
  { person, address }: { person: Limit; address: Limit },
): Promise<NextResponse | null> {
  // First, so that tries from an address that's shut don't use up anybody's own.
  const room = await peekThrottle(supabase, address)
  if (!room.ok) return tooMany(room)
  const own = await throttle(supabase, person)
  return own.ok ? null : tooMany(own)
}

/**
 * One gate for everything a member does with their own PIN, with one shared
 * allowance: ten wrong tries in fifteen minutes, per person, whichever door is
 * being tried and from wherever. Returns null when the PIN is right.
 */
export async function pinGate(
  supabase: SupabaseClient,
  request: Request,
  memberId: string,
  pin: string,
): Promise<NextResponse | null> {
  const person = { scope: "pin", id: memberId, limit: 10, windowSeconds: 15 * 60 }
  const address = { scope: "pin-ip", id: getClientIp(request), limit: 60, windowSeconds: 15 * 60 }
  const refused = await tooManyGuesses(supabase, { person, address })
  if (refused) return refused

  const result = await checkPin(supabase, memberId, pin)
  if (result === "ok") {
    await clearThrottle(supabase, person)
    return null
  }
  if (result === "unset") {
    return NextResponse.json({ error: "You haven't chosen a PIN yet.", code: PIN_NOT_SET }, { status: 409 })
  }
  if (result === "error") return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  await throttle(supabase, address)
  return NextResponse.json({ error: "That's not your PIN. Try again." }, { status: 401 })
}
