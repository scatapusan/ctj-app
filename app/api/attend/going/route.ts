import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { moreThanARoom } from "@/lib/full-room"
import { rememberPeople } from "@/lib/people-cookie"
import { getPublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/** Somebody who's in is neither coming nor not coming. The page they're on is older than that. */
const HERE = () => NextResponse.json({ error: "You're checked in already.", code: "HERE" }, { status: 409 })

async function anyIsHere(supabase: SupabaseClient, eventId: string, ids: string[]): Promise<boolean> {
  const { data } = await supabase.from("attendance").select("id").eq("event_id", eventId).eq("status", "attended").in("member_id", ids).limit(1)
  return Boolean(data?.length)
}

/**
 * "I'm coming." Lets leaders know how many chairs and how much food, and puts
 * the person at the top of the door list on the day.
 *
 * It is a sign-up, so it never counts as having come, and nothing is said or
 * shown about someone who changes their mind. Until the event is over, it's
 * true: they are on their way, or they can't make it after all.
 *
 * POST { eventId, memberIds, going, remember? } -> { ok }, or 409 HERE
 */
export async function POST(request: Request) {
  const refused = moreThanARoom(request, "going")
  if (refused) return refused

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
  // Also once the doors are open. Somebody has a page from this morning, or is putting on their shoes.
  if (event.window === "over") return NextResponse.json({ error: "This event is over.", code: "OVER" }, { status: 409 })

  const supabase = createRouteHandlerClient()
  if (body.going) {
    for (const memberId of ids) {
      const { error } = await supabase
        .from("attendance")
        .insert({ member_id: memberId, event_id: event.id, status: "registered" })
      // 23505: they've said so already, or they're in.
      if (error && error.code !== "23505") {
        console.error("going insert error:", error.message)
        return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
      }
    }
    if (await anyIsHere(supabase, event.id, ids)) return HERE()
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
    if (await anyIsHere(supabase, event.id, ids)) return HERE()
  }
  return NextResponse.json({ ok: true })
}
