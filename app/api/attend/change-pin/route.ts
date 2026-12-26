import { NextResponse } from "next/server"
import { pinMark, readSession, writeSession } from "@/lib/admin-session"
import { newPinProblem } from "@/lib/pin"
import { pinGate } from "@/lib/pin-gate"
import { changePin } from "@/lib/pin-server"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * Swap one PIN for another. Every leader sign-in opened with the old one ends,
 * except the one doing the changing.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const currentPin = typeof body.currentPin === "string" ? body.currentPin : ""
  if (!isUuid(body.memberId) || !currentPin) {
    return NextResponse.json({ error: "Type your current PIN." }, { status: 400 })
  }
  const problem = newPinProblem(body.newPin)
  if (problem) return NextResponse.json({ error: problem, field: "newPin" }, { status: 400 })
  if (body.newPin === currentPin) {
    return NextResponse.json({ error: "That's the PIN you already have.", field: "newPin" }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const refused = await pinGate(supabase, request, body.memberId, currentPin)
  if (refused) return refused

  // What's stored now. Once PINs are hashed, that isn't what was sent.
  let stored: string | null
  try {
    stored = await changePin(supabase, body.memberId, currentPin, body.newPin as string)
  } catch (error) {
    console.error("change pin error:", (error as Error).message)
    return NextResponse.json({ error: "Couldn't change your PIN. Please try again." }, { status: 500 })
  }
  if (stored === null) {
    return NextResponse.json({ error: "Your PIN was changed a moment ago, maybe by an admin. Try again with the new one." }, { status: 409 })
  }

  const session = await readSession()
  if (session?.memberId === body.memberId) {
    await writeSession({
      ...session,
      pinAt: Math.floor(Date.now() / 1000),
      pinMark: pinMark(body.memberId, stored),
    })
  }
  return NextResponse.json({ ok: true })
}
