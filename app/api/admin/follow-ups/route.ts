import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { FollowUpAction, FollowUpsResponse } from "@/lib/api-types"
import { isMissing } from "@/lib/migrated"
import { careList, loadFollowUps } from "@/lib/people"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

const ACTIONS: FollowUpAction[] = ["claimed", "messaged", "replied", "coming", "not_now", "moved", "wrong_number", "disciples", "lifeline"]

/** Who to reach out to, and who already has. Names only; numbers are asked for one at a time. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, followUps] = await Promise.all([loadRoster(supabase), loadFollowUps(supabase)])
    const { timeline, today } = roster
    const care = await careList(supabase, roster, followUps.rows, guard.session.memberId)
    const fellowships = timeline.held.filter(
      (event) => event.event_date < today && event.registration_mode !== "retreat",
    )
    const response: FollowUpsResponse = {
      enabled: followUps.enabled,
      ...care,
      recentEvents: fellowships
        .slice(-3)
        .reverse()
        .map((event) => ({
          id: event.id,
          name: event.name,
          day: event.event_date,
          attended: timeline.attendedCount(event.id),
          headcount: event.headcount ?? null,
          complete: timeline.isComplete(event.id),
        })),
      completeLists: fellowships.slice(-2).filter((event) => timeline.isComplete(event.id)).length,
    }
    return NextResponse.json(response)
  } catch (error) {
    console.error("follow-ups error:", error)
    return NextResponse.json({ error: "Couldn't load the list. Please try again." }, { status: 500 })
  }
}

/** Record a tap: { memberId, action }. There is nothing to type, on purpose. */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const { memberId, action } = (await request.json().catch(() => ({}))) as { memberId?: unknown; action?: unknown }
  if (!isUuid(memberId) || !ACTIONS.includes(action as FollowUpAction)) {
    return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const { data: leader } = await supabase.from("members").select("first_name").eq("id", guard.session.memberId).maybeSingle()
  const by = leader?.first_name ?? "A leader"
  const { error } = await supabase
    .from("follow_ups")
    .insert({ member_id: memberId, leader_id: guard.session.memberId, leader_name: by, action })
  if (isMissing(error)) {
    return NextResponse.json({ error: "Follow-ups need the database update first. Ask an admin." }, { status: 409 })
  }
  if (error?.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
  if (error) {
    console.error("follow-up save error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, latest: { action, by, at: new Date().toISOString() } })
}
