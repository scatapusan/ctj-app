import { NextResponse } from "next/server"
import { requireRoleOrScreen } from "@/lib/admin-auth"
import { hasPin, nowSeconds, writeSession } from "@/lib/admin-session"
import { checkCode, sendCode } from "@/lib/sign-in-code"

/**
 * The other way past "Your PIN first": a code to the leader's own email. Never
 * to one they type, or a phone left open would let anybody in.
 *
 * POST            send it
 * PUT  { code }   details open for the next twelve hours
 */
export async function POST(request: Request) {
  const guard = await requireRoleOrScreen()
  return guard.ok ? sendCode(request, guard.session.email, { noPin: !hasPin(guard.session) }) : guard.response
}

export async function PUT(request: Request) {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response

  const { code } = (await request.json().catch(() => ({}))) as { code?: unknown }
  const leader = await checkCode(request, code)
  if (leader instanceof NextResponse) return leader
  if (leader.id !== guard.session.memberId) {
    // Asked for on the sign-in page, for somebody else.
    return NextResponse.json({ error: "That code is for someone else. Ask for your own.", code: "NEW_CODE" }, { status: 410 })
  }
  const now = nowSeconds()
  await writeSession({ ...guard.session, pinAt: now, codeAt: now, screen: undefined })
  return NextResponse.json({ ok: true })
}
