import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import { pushLifelineToSheets } from "@/lib/attend-sheets"
import { loadDiscipling, NEEDS_UPDATE } from "@/lib/discipling"
import { cleanLifelineInput } from "@/lib/lifeline-input"
import { savePeople } from "@/lib/lifeline-people"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

const gone = () => NextResponse.json({ error: "That Lifeline no longer exists." }, { status: 404 })

/** Every time it met, newest first. The Lifeline itself comes with everything else, and with only the latest of these. */
export async function GET(_request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  try {
    const { met } = await loadDiscipling(createRouteHandlerClient())
    return NextResponse.json({ met: met.filter((one) => one.lifelineId === id) })
  } catch (error) {
    console.error("lifeline meetings error:", error)
    return NextResponse.json({ error: "Couldn't load when they met. Please try again." }, { status: 500 })
  }
}

/** Change a Lifeline or who's in it, or close it with { active: false }. What it did is kept either way. */
export async function PATCH(request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return gone()

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, people, problem } = cleanLifelineInput(body, { creating: false })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (Object.keys(values).length + people.join.length + people.leave.length === 0) return NextResponse.json({ error: "Nothing to change." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data, error } = await (Object.keys(values).length > 0
    ? supabase.from("lifelines").update(values).eq("id", id).select("id").maybeSingle()
    : supabase.from("lifelines").select("id").eq("id", id).maybeSingle())
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error?.code === "23503") return NextResponse.json({ error: "That lesson was deleted. Pick another." }, { status: 409 })
  if (error) {
    console.error("lifeline update error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!data) return gone()
  // Closed, it isn't anybody's Lifeline anymore, in the Google Sheet either.
  if ("is_active" in values) afterResponse(() => pushLifelineToSheets(id))
  const refused = await savePeople(supabase, id, people)
  return refused ? NextResponse.json({ error: refused.error }, { status: refused.status }) : NextResponse.json({ ok: true })
}
