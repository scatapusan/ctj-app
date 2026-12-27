import { NextResponse } from "next/server"
import { unavailable } from "@/lib/admin-auth"
import { isPinFresh, needsRenewal, readSession, writeSession } from "@/lib/admin-session"
import { confirmLeader } from "@/lib/leader-check"

/**
 * Who is signed in. The console asks on load and whenever it comes back into
 * view; each visit pushes the sign-in's expiry out again. With ?look it only looks.
 */
export async function GET(request: Request) {
  const cookie = await readSession()
  if (!cookie) return NextResponse.json({ authenticated: false })

  const check = await confirmLeader(cookie)
  if (check.status === "unavailable") return unavailable()
  if (check.status === "ended") return NextResponse.json({ authenticated: false })

  const { session } = check
  // Not beside the big screen: written a moment too late, it would open again what has just been closed (app/api/admin/screen).
  const only = new URL(request.url).searchParams.has("look")
  if (!only && needsRenewal(session)) await writeSession(session)
  return NextResponse.json({
    authenticated: true,
    memberId: session.memberId,
    email: session.email,
    role: session.role,
    pinFresh: isPinFresh(session),
    /** Everything but the big screen is closed in this browser. */
    screen: session.screen === true,
  })
}
