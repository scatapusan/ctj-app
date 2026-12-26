import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { PassInfo } from "@/lib/api-types"
import { arrive } from "@/lib/arrive"
import { pushAttendanceToSheets } from "@/lib/attend-sheets"
import { openForCheckIn, passFor } from "@/lib/check-in"
import { rememberPeople } from "@/lib/people-cookie"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { tooMany } from "@/lib/throttle"
import { isUuid } from "@/lib/validate"

interface MemberRow {
  id: string
  first_name: string
  last_name: string
  email: string
  birthdate: string | null
}

/**
 * "I'm here." Checks in one person, or up to four who share a phone.
 *
 * Doing it twice is fine: the second time returns the same pass. Someone who
 * said beforehand that they're coming is marked as arrived.
 *
 * POST { eventId, memberIds, remember? } -> { event, passes }
 */
export async function POST(request: Request) {
  const limited = rateLimit(`check-in:${getClientIp(request)}`, 150, 60_000)
  if (!limited.ok) return tooMany(limited)

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const ids = [...new Set(Array.isArray(body.memberIds) ? body.memberIds : [])].filter(isUuid).slice(0, 4)
  if (!isUuid(body.eventId) || ids.length === 0) {
    return NextResponse.json({ error: "Something's missing. Please start again." }, { status: 400 })
  }

  const event = await openForCheckIn(body.eventId)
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

  const passes: PassInfo[] = []
  try {
    for (const member of ids.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined)) {
      const { at, already } = await arrive(supabase, { eventId: event.id, memberId: member.id, at: new Date().toISOString() })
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
