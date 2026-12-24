import { NextResponse } from "next/server"
import { pinMark, readSession, writeSession } from "@/lib/admin-session"
import { newPinProblem } from "@/lib/pin"
import { pinGate } from "@/lib/pin-gate"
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

  const { data: saved, error } = await supabase
    .from("members")
    .update({ pin: body.newPin })
    .eq("id", body.memberId)
    // Read it back: once PINs are hashed, what's stored isn't what was sent.
    .select("id, pin")
    .single()
  if (error) {
    console.error("change pin error:", error.message)
    return NextResponse.json({ error: "Couldn't change your PIN. Please try again." }, { status: 500 })
  }

  const session = await readSession()
  if (session?.memberId === body.memberId) {
    await writeSession({
      ...session,
      pinAt: Math.floor(Date.now() / 1000),
      pinMark: pinMark(saved.id as string, saved.pin as string),
    })
  }
  return NextResponse.json({ ok: true })
}
