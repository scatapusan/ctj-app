import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { readTalk } from "@/lib/talks"
import { isUuid } from "@/lib/validate"

/**
 * "We talked": { id, personId, day, how }. The phone makes the id, so a second
 * try is still one, and Undo knows which. There's nothing to type, on purpose.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const talk = readTalk((await request.json().catch(() => ({}))) as Record<string, unknown>, manilaDay())
  if (!talk || talk.personId === guard.session.memberId) return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  const { id, personId, day, how } = talk

  const { error } = await createRouteHandlerClient()
    .from("talks")
    .upsert({ id, member_id: personId, leader_id: guard.session.memberId, talked_on: day, how }, { onConflict: "id", ignoreDuplicates: true })
  if (!error) return NextResponse.json({ ok: true })
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
  console.error("talk save error:", error.message)
  return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
}

/** Take one back: { id }. Whoever noted it can, and an admin. Not there means that it's done already. */
export async function DELETE(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(id)) return NextResponse.json({ error: "Couldn't undo that." }, { status: 400 })

  const { memberId, role } = guard.session
  const taking = createRouteHandlerClient().from("talks").delete().eq("id", id)
  const { error } = await (role === "admin" ? taking : taking.eq("leader_id", memberId))
  if (error && !isMissing(error)) {
    console.error("talk undo error:", error.message)
    return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
