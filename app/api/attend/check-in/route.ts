import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { PassInfo } from "@/lib/api-types"
import { arrive, takeBack } from "@/lib/arrive"
import { pushAttendanceToSheets, takeBackInSheets } from "@/lib/attend-sheets"
import { openForCheckIn, passFor } from "@/lib/check-in"
import { moreThanARoom } from "@/lib/full-room"
import { isOwnMark, noteOwnMarks } from "@/lib/own-marks"
import { rememberPeople } from "@/lib/people-cookie"
import { getPublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

interface MemberRow {
  id: string
  first_name: string
  last_name: string
  email: string
  birthdate: string | null
}

/** A page waits 15 seconds for an answer (lib/api-client.ts), so whatever it sent has arrived by then, or it never will. */
const ON_ITS_WAY_MS = 20_000

async function whoAndWhere(request: Request) {
  const refused = moreThanARoom(request, "check-in")
  if (refused) return refused
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const ids = [...new Set(Array.isArray(body.memberIds) ? body.memberIds : [])].filter(isUuid).slice(0, 4)
  if (!isUuid(body.eventId) || ids.length === 0) {
    return NextResponse.json({ error: "Something's missing. Please start again." }, { status: 400 })
  }
  return { body, ids, eventId: body.eventId }
}

/**
 * "I'm here." Checks in one person, or up to four who share a phone.
 *
 * Doing it twice is fine: the second time returns the same pass. Someone who
 * said beforehand that they're coming is marked as arrived.
 *
 * `triedMs` says how long ago this page sent the same thing and got no answer.
 * A mark from that very moment is its own, so it can take that back too. One from
 * later isn't: it's somebody's who really came.
 *
 * POST { eventId, memberIds, remember?, triedMs? } -> { event, passes }
 */
export async function POST(request: Request) {
  const asked = await whoAndWhere(request)
  if (asked instanceof NextResponse) return asked
  const { body, ids, eventId } = asked

  const event = await openForCheckIn(eventId)
  if (event instanceof NextResponse) return event

  const supabase = createRouteHandlerClient()
  const { data: members, error: membersError } = await supabase
    .from("members")
    .select("id, first_name, last_name, email, birthdate")
    .in("id", ids)
    .returns<MemberRow[]>()
  if (membersError) {
    console.error("check-in members error:", membersError.message)
    return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
  }
  if (!members || members.length === 0) {
    return NextResponse.json({ error: "We couldn't find you. Try your email or cellphone number." }, { status: 404 })
  }

  const tried = (Array.isArray(body.triedMs) ? body.triedMs.slice(0, 3) : []).flatMap((ago) => (typeof ago === "number" && ago > 0 ? Date.now() - ago : []))
  const isFromThen = (at: string) => tried.some((then) => Math.abs(Date.parse(at) - then) < ON_ITS_WAY_MS)
  const passes: PassInfo[] = []
  try {
    for (const member of ids.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined)) {
      const { at, already } = await arrive(supabase, { eventId: event.id, memberId: member.id, at: new Date().toISOString() })
      if (event.doorsOpen && (!already || isFromThen(at))) await noteOwnMarks(event.id, [{ memberId: member.id, at }])
      if (!already) afterResponse(() => pushAttendanceToSheets(supabase, member, event.id))
      passes.push(await passFor(supabase, member, event, { at, already }))
    }
  } catch (error) {
    console.error("check-in error:", error)
    return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
  }

  if (body.remember === true) await rememberPeople(passes.map((pass) => pass.memberId))
  return NextResponse.json({ ok: true, event, passes })
}

/**
 * "I'm not there yet." Only until the doors open: "I'm here already" is one tap
 * away for somebody at home, and the door's list and the big screen would say
 * that they've come. And only in the browser that said so. For the rest, and from
 * then on, it takes a leader.
 *
 * DELETE { eventId, memberIds } -> { ok }
 */
export async function DELETE(request: Request) {
  const asked = await whoAndWhere(request)
  if (asked instanceof NextResponse) return asked
  const { ids, eventId } = asked

  const notNow = (error: string, status: number) => NextResponse.json({ error }, { status })
  const event = await getPublicEvent(eventId)
  if (event === undefined) return notNow("That didn't go through. Please tap again.", 503)
  const askALeader = () => notNow("Tell a leader, and they'll take you off the list.", 409)
  if (!event?.doorsOpen || event.mode === "retreat") return askALeader()

  const supabase = createRouteHandlerClient()
  try {
    const { data: rows, error } = await supabase
      .from("attendance")
      .select("id, member_id, checked_in_at, attended_at")
      .eq("event_id", event.id)
      .eq("status", "attended")
      .in("member_id", ids)
      .returns<{ id: string; member_id: string; checked_in_at: string; attended_at: string | null }[]>()
    if (error) throw new Error(error.message)
    const own = await Promise.all(rows.map((row) => isOwnMark(event.id, row.member_id, row.attended_at ?? row.checked_in_at)))
    if (own.includes(false)) return askALeader()
    for (const row of rows) {
      await takeBack(supabase, row)
      afterResponse(() => takeBackInSheets(supabase, row.member_id, event.id, row.attended_at ?? row.checked_in_at))
    }
  } catch (error) {
    console.error("check-in undo error:", error)
    return notNow("That didn't go through. Please tap again.", 500)
  }
  return NextResponse.json({ ok: true })
}
