import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { FollowUpAction, FollowUpsResponse } from "@/lib/api-types"
import { loadDiscipling } from "@/lib/discipling"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { careList, loadFollowUps } from "@/lib/people"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { lastTimesOf, loadTalks } from "@/lib/talks"
import { isUuid } from "@/lib/validate"

const ACTIONS: FollowUpAction[] = ["claimed", "messaged", "replied", "coming", "not_now", "moved", "wrong_number", "disciples", "lifeline"]

/** Who to reach out to, and who already has. Names only; numbers are asked for one at a time. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, followUps, discipling, talks] = await Promise.all([
      loadRoster(supabase),
      loadFollowUps(supabase),
      loadDiscipling(supabase),
      loadTalks(supabase, manilaDay()),
    ])
    const { timeline, today } = roster
    const lately = lastTimesOf(roster, discipling, talks, [])
    const care = await careList(supabase, roster, followUps.rows, (id) => lately(id).talked, guard.session.memberId)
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

const NOT_YET = () => NextResponse.json({ error: "Follow-ups need the database update first. Ask an admin." }, { status: 409 })

/** Record a tap: { id, memberId, action }. The phone makes the id, to take it back with. There is nothing to type, on purpose. */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const { id, memberId, action } = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(memberId) || !ACTIONS.includes(action as FollowUpAction)) {
    return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const { data: leader } = await supabase.from("members").select("first_name").eq("id", guard.session.memberId).maybeSingle()
  const by = leader?.first_name ?? "A leader"
  const { error } = await supabase
    .from("follow_ups")
    .insert({ id: isUuid(id) ? id : undefined, member_id: memberId, leader_id: guard.session.memberId, leader_name: by, action })
  if (isMissing(error)) return NOT_YET()
  if (error?.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
  if (error) {
    console.error("follow-up save error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, latest: { action, by, at: new Date().toISOString() } })
}

/** Take back a tap of one's own: { id }. What was there before it counts again, whoever's that was. */
export async function DELETE(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = (await request.json().catch(() => ({}))) as Record<string, unknown>
  if (!isUuid(id)) return NextResponse.json({ error: "Couldn't undo that." }, { status: 400 })

  const { error } = await createRouteHandlerClient().from("follow_ups").delete().eq("id", id).eq("leader_id", guard.session.memberId)
  if (isMissing(error)) return NOT_YET()
  if (error) {
    console.error("follow-up undo error:", error.message)
    return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
