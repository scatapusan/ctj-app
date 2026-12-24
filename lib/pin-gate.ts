import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { checkPin } from "@/lib/pin-server"
import { getClientIp } from "@/lib/rate-limit"
import { clearThrottle, throttle, tooMany } from "@/lib/throttle"

/** The code the profile screens watch for to offer "choose your PIN". */
export const PIN_NOT_SET = "PIN_NOT_SET"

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
  const byMember = { scope: "pin", id: memberId, limit: 10, windowSeconds: 15 * 60 }
  const [forMember, forIp] = await Promise.all([
    throttle(supabase, byMember),
    throttle(supabase, { scope: "pin-ip", id: getClientIp(request), limit: 60, windowSeconds: 15 * 60 }),
  ])
  if (!forMember.ok) return tooMany(forMember)
  if (!forIp.ok) return tooMany(forIp)

  const result = await checkPin(supabase, memberId, pin)
  if (result === "ok") {
    await clearThrottle(supabase, byMember)
    return null
  }
  if (result === "unset") {
    return NextResponse.json({ error: "You haven't chosen a PIN yet.", code: PIN_NOT_SET }, { status: 409 })
  }
  if (result === "error") return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  return NextResponse.json({ error: "That's not your PIN. Try again." }, { status: 401 })
}
