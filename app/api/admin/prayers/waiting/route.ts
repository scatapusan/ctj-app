import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { countWaiting, loadPrayers, logProblem } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"

/** How many wait to be read, for the menu. Only a number, so it asks for no PIN. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  try {
    const { prayers } = await loadPrayers(createRouteHandlerClient())
    return NextResponse.json(countWaiting(prayers))
  } catch (error) {
    logProblem("count what waits", error)
    return NextResponse.json({ error: "Couldn't count the prayers." }, { status: 500 })
  }
}
