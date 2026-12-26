import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { isCodeFresh, nowSeconds, pinMark, writeSession } from "@/lib/admin-session"
import { logAction } from "@/lib/leader-log"
import { newPinProblem } from "@/lib/pin"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/**
 * A leader chooses a PIN without knowing the old one, or for the first time.
 * Only their own, and only in the fifteen minutes after a code from their email:
 * that's what says it is them. Their other phones sign in again, as after any
 * change of PIN. This one stays.
 *
 * With the old PIN it's /api/attend/change-pin.
 *
 * POST { newPin }
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { session } = guard
  if (!isCodeFresh(session)) {
    return NextResponse.json({ error: "Your code was a while ago. Ask for a new one first.", code: "CODE_NEEDED" }, { status: 401 })
  }

  const { newPin } = (await request.json().catch(() => ({}))) as { newPin?: unknown }
  const problem = newPinProblem(newPin)
  if (problem) return NextResponse.json({ error: problem, field: "newPin" }, { status: 400 })

  const { data: saved, error } = await createRouteHandlerClient()
    .from("members")
    .update({ pin: newPin })
    .eq("id", session.memberId)
    // Read it back: once PINs are hashed, what's stored isn't what was sent.
    .select("pin")
    .single<{ pin: string }>()
  if (error) {
    console.error("new pin error:", error.message)
    return NextResponse.json({ error: "Couldn't save your PIN. Please try again." }, { status: 500 })
  }
  await writeSession({ ...session, pinAt: nowSeconds(), pinMark: pinMark(session.memberId, saved.pin) })
  await logAction(session, "new_pin")
  return NextResponse.json({ ok: true })
}
