import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { PassInfo } from "@/lib/api-types"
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
 * "Nandito na ako." Checks in one person, or up to four who share a phone.
 *
 * Doing it twice is fine: the second time returns the same pass. Someone who
 * signed up beforehand is marked as arrived; they used to be told "you're
 * already checked in", walk in, and go down as a no-show.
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

  const { event, problem } = await openForCheckIn(body.eventId)
  if (problem !== null) return NextResponse.json({ error: problem, code: "NOT_OPEN" }, { status: 409 })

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
    return NextResponse.json({ error: "We couldn't find you. Try your email or mobile number." }, { status: 404 })
  }

  const passes: PassInfo[] = []
  for (const member of ids.map((id) => members.find((m) => m.id === id)).filter((m) => m !== undefined)) {
    const now = new Date().toISOString()
    let attendedAt = now
    let already = false

    const { error: insertError } = await supabase
      .from("attendance")
      .insert({ member_id: member.id, event_id: event.id, checked_in_at: now, attended_at: now })

    if (insertError?.code === "23505") {
      // There's a row already. If it was only a sign-up, they've now arrived.
      const { data: flipped } = await supabase
        .from("attendance")
        .update({ status: "attended", attended_at: now })
        .eq("member_id", member.id)
        .eq("event_id", event.id)
        .eq("status", "registered")
        .select("id")
        .maybeSingle()
      if (!flipped) {
        already = true
        const { data: row } = await supabase
          .from("attendance")
          .select("checked_in_at, attended_at")
          .eq("member_id", member.id)
          .eq("event_id", event.id)
          .maybeSingle()
        attendedAt = (row?.attended_at ?? row?.checked_in_at ?? now) as string
      }
    } else if (insertError) {
      console.error("check-in insert error:", insertError.message)
      return NextResponse.json({ error: "That didn't go through. Please tap again." }, { status: 500 })
    }

    if (!already) afterResponse(() => pushAttendanceToSheets(supabase, member, event.id))
    passes.push(await passFor(supabase, member, event, attendedAt, already))
  }

  if (body.remember === true) await rememberPeople(passes.map((pass) => pass.memberId))
  return NextResponse.json({ ok: true, event, passes })
}
