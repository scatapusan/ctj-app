import { NextResponse } from "next/server"
import { requireRoleOrScreen } from "@/lib/admin-auth"
import { writeSession } from "@/lib/admin-session"

/**
 * The big screen is about to open in this browser, for everyone to see. From now
 * on it opens nothing else: "Close", Back and any other page ask for the PIN.
 */
export async function POST() {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response
  await writeSession({ ...guard.session, pinAt: 0, codeAt: undefined, screen: true })
  return NextResponse.json({ ok: true })
}
