import { NextResponse } from "next/server"
import { signIn } from "@/lib/leader-check"
import { checkCode, sendCode } from "@/lib/sign-in-code"

/**
 * Leader sign-in with a code from their email.
 *
 * Open to anyone, like the sign-in with a PIN. What keeps it safe, and why the
 * answers give nothing away, is in lib/sign-in-code.ts.
 *
 * POST { email }  send a code there, if that's a leader's
 * PUT  { code }   sign in, in the browser that asked for it
 */
export async function POST(request: Request) {
  const { email } = (await request.json().catch(() => ({}))) as { email?: unknown }
  return sendCode(request, typeof email === "string" ? email.trim().toLowerCase() : "")
}

export async function PUT(request: Request) {
  const { code } = (await request.json().catch(() => ({}))) as { code?: unknown }
  const leader = await checkCode(request, code)
  if (leader instanceof NextResponse) return leader
  await signIn(leader, "code")
  return NextResponse.json({ ok: true, role: leader.role })
}
