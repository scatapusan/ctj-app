import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

/**
 * Close the door: record how many people were in the room.
 *
 * The headcount is what makes the list trustworthy. Without it the app can't
 * tell "wasn't there" from "nobody tapped them in".
 *
 * POST   { headcount }   close, or correct the number
 * DELETE                 open it again
 */
export async function POST(request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  const { headcount } = (await request.json().catch(() => ({}))) as { headcount?: unknown }
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  if (typeof headcount !== "number" || !Number.isInteger(headcount) || headcount < 0 || headcount > 5000) {
    return NextResponse.json({ error: "How many people were in the room?" }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const { data: leader } = await supabase.from("members").select("first_name").eq("id", guard.session.memberId).maybeSingle()
  const { data, error } = await supabase
    .from("events")
    .update({ headcount, door_closed_at: new Date().toISOString(), door_closed_by: leader?.first_name ?? "A leader" })
    .eq("id", id)
    .select("id")
    .maybeSingle()
  // Before the migration the recap still works; only the number isn't kept.
  if (isMissing(error)) return NextResponse.json({ ok: true, saved: false })
  if (error) {
    console.error("close door error:", error.message)
    return NextResponse.json({ error: "Couldn't save the headcount. Please try again." }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  return NextResponse.json({ ok: true, saved: true })
}

export async function DELETE(_request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  const { error } = await createRouteHandlerClient()
    .from("events")
    .update({ headcount: null, door_closed_at: null, door_closed_by: null })
    .eq("id", id)
  if (error && !isMissing(error)) {
    console.error("reopen door error:", error.message)
    return NextResponse.json({ error: "Couldn't reopen it. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
