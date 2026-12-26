import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { saveWhoComes } from "@/lib/lifeline-people"
import { mayChange } from "@/lib/meetup-access"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid, onlyUuids } from "@/lib/validate"

/** Take back a "We met", for Undo and for mistakes. { leave } has who joined the Lifeline with it, and goes out again. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That meeting was already removed." }, { status: 404 })

  const leave = onlyUuids(((await request.json().catch(() => ({}))) as Record<string, unknown>).leave)

  const supabase = createRouteHandlerClient()
  try {
    const refused = await mayChange(supabase, id, guard.session)
    if (refused) return NextResponse.json({ error: refused.error }, { status: refused.status })
    if (leave.length > 0) {
      // They go first. Once the meeting has gone, nothing says anymore which Lifeline it was of.
      const { data, error } = await supabase.from("meetups").select("lifeline_id").eq("id", id).maybeSingle<{ lifeline_id: string | null }>()
      if (error) throw new Error(error.message)
      if (data?.lifeline_id) await saveWhoComes(supabase, data.lifeline_id, { join: [], leave })
    }
    const { error } = await supabase.from("meetups").delete().eq("id", id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("meeting remove error:", error)
    return NextResponse.json({ error: "Couldn't remove that. Please try again." }, { status: 500 })
  }
}
