import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { mayChange } from "@/lib/meetup-access"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/** Take back a "We met", for Undo and for mistakes. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That meeting was already removed." }, { status: 404 })

  const supabase = createRouteHandlerClient()
  try {
    const refused = await mayChange(supabase, id, guard.session)
    if (refused) return NextResponse.json({ error: refused.error }, { status: refused.status })
    const { error } = await supabase.from("meetups").delete().eq("id", id)
    if (error) throw new Error(error.message)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("meeting remove error:", error)
    return NextResponse.json({ error: "Couldn't remove that. Please try again." }, { status: 500 })
  }
}
