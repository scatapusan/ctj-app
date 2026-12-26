import { NextResponse } from "next/server"
import { rememberPeople } from "@/lib/people-cookie"
import { getPublicEvent } from "@/lib/public-events"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { tooMany } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

/**
 * "I'm coming." Lets leaders know how many chairs and how much food, and puts
 * the person at the top of the door list on the day.
 *
 * It is a sign-up, so it never counts as having come, and nothing is said or
 * shown about someone who changes their mind.
 *
 * POST { eventId, memberIds, going, remember? } -> { ok }
 */
export async function POST(request: Request) {
  const limited = rateLimit(`going:${getClientIp(request)}`, 60, 60_000)
  if (!limited.ok) return tooMany(limited)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const ids = [...new Set(Array.isArray(body.memberIds) ? body.memberIds : [])].filter(isUuid).slice(0, 4)
  if (!isUuid(body.eventId) || ids.length === 0 || typeof body.going !== "boolean") {
    return NextResponse.json({ error: "Something's missing. Please start again." }, { status: 400 })
  }

  const event = await getPublicEvent(body.eventId)
  if (event === undefined) {
    return NextResponse.json({ error: "We couldn't load the event just now. Please tap again." }, { status: 503 })
  }
  if (!event) return NextResponse.json({ error: "We couldn't find that event." }, { status: 404 })
  if (event.mode === "retreat") {
    return NextResponse.json({ error: "Retreats have their own sign-up." }, { status: 409 })
  }
  if (event.window !== "upcoming") {
    return NextResponse.json({ error: "This event is today, or already over. If you're there, just check in.", code: "NOT_UPCOMING" }, { status: 409 })
  }

  const supabase = createRouteHandlerClient()
  if (body.going) {
    for (const memberId of ids) {
      const { error } = await supabase
        .from("attendance")
        .insert({ member_id: memberId, event_id: event.id, status: "registered" })
      // 23505: they've said so already.
      if (error && error.code !== "23505") {
        console.error("going insert error:", error.message)
        return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
      }
    }
    if (body.remember === true) await rememberPeople(ids)
  } else {
    const { error } = await supabase
      .from("attendance")
      .delete()
      .eq("event_id", event.id)
      .in("member_id", ids)
      .eq("status", "registered")
    if (error) {
      console.error("going delete error:", error.message)
      return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
    }
  }
  return NextResponse.json({ ok: true })
}
