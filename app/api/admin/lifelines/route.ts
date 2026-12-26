import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { cleanLifelineInput } from "@/lib/lifeline-input"
import { savePeople } from "@/lib/lifeline-people"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * Start a Lifeline: { id, name, day, startTime, place, studyId, join }. The
 * form makes the id when it opens, so a second try after a lost reply changes
 * the one that was saved instead of making another.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { values, people, problem } = cleanLifelineInput(body, { creating: true })
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })
  if (!isUuid(body.id)) return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 400 })
  const { id } = body as { id: string }

  const supabase = createRouteHandlerClient()
  const { error } = await supabase.from("lifelines").upsert({ ...values, id })
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error) {
    console.error("lifeline create error:", error.message)
    return NextResponse.json({ error: "Couldn't save the Lifeline. Please try again." }, { status: 500 })
  }
  const refused = await savePeople(supabase, id, people)
  return refused ? NextResponse.json({ error: refused.error }, { status: refused.status }) : NextResponse.json({ ok: true, id })
}
