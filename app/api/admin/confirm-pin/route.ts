import { NextResponse } from "next/server"
import { requireRoleOrScreen } from "@/lib/admin-auth"
import { hasPin, nowSeconds, writeSession } from "@/lib/admin-session"
import { knownAs } from "@/lib/known-browser"
import { canSendMail } from "@/lib/mail"
import { isPinShape } from "@/lib/pin"
import { countTry, forgetTries, triesAtDetails } from "@/lib/pin-gate"
import { verifyPinServer } from "@/lib/pin-server"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { tooMany } from "@/lib/throttle"

/** A signed-in leader types their PIN again, to open details for the next twelve hours. Or a code (code/route.ts). */
export async function POST(request: Request) {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response

  if (!hasPin(guard.session)) {
    return NextResponse.json({ error: "You haven't chosen a PIN yet. Ask an admin for one." }, { status: 409 })
  }
  const { pin } = (await request.json().catch(() => ({}))) as { pin?: unknown }
  if (!isPinShape(pin)) return NextResponse.json({ error: "Your PIN has 4 to 8 digits." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { memberId, email, pinMark } = guard.session
  const limits = triesAtDetails(`${(await knownAs(email)) ?? memberId}:${pinMark}`)
  const allowed = await countTry(supabase, limits)
  if (!allowed.ok) return tooMany(allowed, "tries", canSendMail() ? "use a code" : "ask an admin for a new PIN")

  const valid = await verifyPinServer(supabase, memberId, pin)
  if (valid === null) return NextResponse.json({ error: "Couldn't check that just now. Please try again." }, { status: 503 })
  if (!valid) return NextResponse.json({ error: "That's not your PIN. Try again." }, { status: 401 })

  await forgetTries(supabase, limits)
  await writeSession({ ...guard.session, pinAt: nowSeconds(), screen: undefined })
  return NextResponse.json({ ok: true })
}
