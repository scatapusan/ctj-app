import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { SEMINARS } from "@/lib/insights"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

/**
 * After a seminar: record it for everyone who was there, in one go.
 *
 * It only ever switches a seminar on, and only for people on this event's list,
 * so a wrong tap can't erase what someone finished last year.
 *
 * POST { seminar, memberIds } -> { ok, recorded }
 */
export async function POST(request: Request, { params }: Params) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  const body = (await request.json().catch(() => ({}))) as { seminar?: unknown; memberIds?: unknown }
  const seminar = SEMINARS.find((one) => one.key === body.seminar)
  const chosen = new Set((Array.isArray(body.memberIds) ? body.memberIds : []).filter(isUuid))
  if (!seminar || chosen.size === 0) {
    return NextResponse.json({ error: "Pick a seminar, and at least one person." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const { data: rows, error } = await supabase
    .from("attendance")
    .select("member_id")
    .eq("event_id", id)
    .eq("status", "attended")
  if (error) {
    console.error("seminar read error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  const there = (rows ?? []).map((row) => row.member_id as string).filter((memberId) => chosen.has(memberId))
  if (there.length === 0) return NextResponse.json({ error: "None of them are on this event's list." }, { status: 409 })

  const { data: saved, error: saveError } = await supabase
    .from("members")
    .update({ [seminar.key]: true })
    .in("id", there)
    .eq(seminar.key, false)
    .select("id")
  if (saveError) {
    console.error("seminar save error:", saveError.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, recorded: saved?.length ?? 0, already: there.length - (saved?.length ?? 0) })
}
