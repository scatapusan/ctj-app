import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { writeSession } from "@/lib/admin-session"
import { isPinShape } from "@/lib/pin"
import { verifyPinServer } from "@/lib/pin-server"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { clearThrottle, throttle, tooMany } from "@/lib/throttle"

/** A signed-in leader types their PIN again, to open details for the next twelve hours. */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const { pin } = (await request.json().catch(() => ({}))) as { pin?: unknown }
  if (!isPinShape(pin)) return NextResponse.json({ error: "Your PIN has 4 to 8 digits." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const rule = { scope: "confirm-pin", id: guard.session.memberId, limit: 8, windowSeconds: 15 * 60 }
  const allowed = await throttle(supabase, rule)
  if (!allowed.ok) return tooMany(allowed)

  const valid = await verifyPinServer(supabase, guard.session.memberId, pin)
  if (valid === null) return NextResponse.json({ error: "Couldn't check that just now. Please try again." }, { status: 503 })
  if (!valid) return NextResponse.json({ error: "That's not your PIN. Try again." }, { status: 401 })

  await clearThrottle(supabase, rule)
  await writeSession({ ...guard.session, pinAt: Math.floor(Date.now() / 1000) })
  return NextResponse.json({ ok: true })
}
