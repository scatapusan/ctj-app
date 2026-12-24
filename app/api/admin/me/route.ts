import { NextResponse } from "next/server"
import { isPinFresh, needsRenewal, readSession, writeSession } from "@/lib/admin-session"
import { confirmLeader } from "@/lib/leader-check"

/**
 * Who is signed in. The console asks on load and whenever it comes back into
 * view; each visit pushes the sign-in's expiry out again.
 */
export async function GET() {
  const cookie = await readSession()
  if (!cookie) return NextResponse.json({ authenticated: false })

  const check = await confirmLeader(cookie)
  if (check.status === "unavailable") {
    return NextResponse.json({ error: "Couldn't check your access. Please try again." }, { status: 503 })
  }
  if (check.status === "ended") return NextResponse.json({ authenticated: false })

  const { session } = check
  if (needsRenewal(session)) await writeSession(session)
  return NextResponse.json({
    authenticated: true,
    memberId: session.memberId,
    email: session.email,
    role: session.role,
    pinFresh: isPinFresh(session),
  })
}
