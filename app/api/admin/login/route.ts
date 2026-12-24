import { NextResponse } from "next/server"
import { pinMark, writeSession, type AdminRole } from "@/lib/admin-session"
import { isPinShape, UNSET_PIN } from "@/lib/pin"
import { verifyPinServer } from "@/lib/pin-server"
import { getClientIp } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { clearThrottle, throttle, tooMany } from "@/lib/throttle"
import { isEmail } from "@/lib/validate"

/**
 * Leader sign-in: email and PIN.
 *
 * Every refusal says the same thing, whether the email is unknown, belongs to
 * someone who isn't a leader, or the PIN is wrong. The old version answered a
 * member's email with "You don't have leader access", which told a stranger
 * whose emails were on file.
 *
 * A four-digit PIN has ten thousand combinations, and there used to be no limit
 * on tries here at all.
 */
const REFUSED = "That email and PIN don't match. Check both, or ask an admin."

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const pin = typeof body.pin === "string" ? body.pin.trim() : ""
  if (!isEmail(email) || !isPinShape(pin)) {
    return NextResponse.json({ error: REFUSED }, { status: 401 })
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.ADMIN_SESSION_SECRET) {
    console.error("sign-in: SUPABASE_SERVICE_ROLE_KEY or ADMIN_SESSION_SECRET is not set")
    return NextResponse.json({ error: "Sign-in isn't set up on this server." }, { status: 500 })
  }

  const supabase = createRouteHandlerClient()
  const byEmail = { scope: "login", id: email, limit: 8, windowSeconds: 15 * 60 }
  const [forIp, forEmail] = await Promise.all([
    throttle(supabase, { scope: "login-ip", id: getClientIp(request), limit: 40, windowSeconds: 15 * 60 }),
    throttle(supabase, byEmail),
  ])
  if (!forEmail.ok) return tooMany(forEmail)
  if (!forIp.ok) return tooMany(forIp)

  const { data: member, error } = await supabase
    .from("members")
    .select("id, email, is_admin, is_youth_ya_core, pin")
    .eq("email", email)
    .maybeSingle()
  if (error) {
    console.error("sign-in lookup error:", error.message)
    return NextResponse.json({ error: "Couldn't sign you in just now. Please try again." }, { status: 503 })
  }

  const role: AdminRole | null = member?.is_admin ? "admin" : member?.is_youth_ya_core ? "core" : null
  if (!member || !role || member.pin === UNSET_PIN) {
    return NextResponse.json({ error: REFUSED }, { status: 401 })
  }

  const valid = await verifyPinServer(supabase, member.id, pin)
  if (valid === null) {
    return NextResponse.json({ error: "Couldn't sign you in just now. Please try again." }, { status: 503 })
  }
  if (!valid) return NextResponse.json({ error: REFUSED }, { status: 401 })

  await clearThrottle(supabase, byEmail)
  await writeSession({
    memberId: member.id,
    email: member.email,
    role,
    pinAt: Math.floor(Date.now() / 1000),
    pinMark: pinMark(member.id, member.pin),
  })
  return NextResponse.json({ ok: true, role })
}
