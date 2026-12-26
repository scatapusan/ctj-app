import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import type { ContactResponse } from "@/lib/api-types"
import { helloToParent, helloToThem, whenLong, whenNext, type ContactReason } from "@/lib/event-texts"
import { came, treatAsMinor } from "@/lib/insights"
import { manilaDay } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
import { nextFellowship } from "@/lib/next-fellowship"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * Who a leader may message about someone, one person at a time.
 *
 * THE RULE: for anyone under 18, and anyone whose birthday we don't know, it is
 * their parent or guardian, never them. An app that hands every leader a
 * one-tap private message to every thirteen-year-old is not one the church
 * should run. When there's no guardian on file the answer is to ask in person.
 *
 * GET ?memberId=&about=welcome|missed|birthday
 */
export async function GET(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const params = new URL(request.url).searchParams
  const memberId = params.get("memberId")
  const about = params.get("about") as ContactReason
  if (!isUuid(memberId)) return NextResponse.json({ error: "Who?" }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const today = manilaDay()
  const [person, leader, lists, events] = await Promise.all([
    supabase
      .from("members")
      .select("first_name, nickname, birthdate, contact_number, emergency_contact_name, emergency_contact_number")
      .eq("id", memberId)
      .maybeSingle(),
    supabase.from("members").select("first_name").eq("id", guard.session.memberId).maybeSingle(),
    supabase
      .from("attendance")
      .select("event_id, status, guardian_name, guardian_contact")
      .eq("member_id", memberId)
      .order("checked_in_at", { ascending: false }),
    // "*" because the start time is a newer column.
    supabase.from("events").select("*"),
  ])
  const failed = person.error ?? leader.error ?? lists.error ?? events.error
  if (failed) {
    console.error("contact read error:", failed.message)
    return NextResponse.json({ error: "Couldn't load that. Please try again." }, { status: 500 })
  }
  const member = person.data
  if (!member) return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })

  const minor = treatAsMinor(member.birthdate as string | null)
  const name = (member.nickname || member.first_name) as string
  const me = (leader.data?.first_name as string | undefined) ?? "a leader"

  // Someone who is in at today's already is told about the one after it.
  const been = (events.data ?? []).filter((event) => lists.data?.some((row) => row.event_id === event.id && came(row)))
  const next = nextFellowship((events.data ?? []).filter((event) => !been.includes(event)))
  const latest = been.sort((a, b) => String(a.event_date).localeCompare(String(b.event_date))).at(-1)
  const words = {
    name,
    me,
    next: next && whenNext(next, today, minor ? whenLong : undefined),
    retreat: latest?.registration_mode === "retreat" ? (latest.name as string) : null,
  }

  // The name and the number from the same place: greeting a parent by somebody
  // else's name is worse than not knowing it.
  const signUp = lists.data?.find((row) => row.guardian_contact)
  const guardian: { name: string | null; number: string | null } = member.emergency_contact_number
    ? { name: member.emergency_contact_name, number: member.emergency_contact_number }
    : { name: signUp?.guardian_name ?? null, number: signUp?.guardian_contact ?? null }

  const response: ContactResponse = minor
    ? {
        who: "guardian",
        name: guardian.name,
        number: guardian.number && formatMobile(guardian.number),
        missingGuardian: !guardian.number,
        message: helloToParent(about, words),
      }
    : {
        who: "self",
        name,
        number: member.contact_number && formatMobile(member.contact_number),
        missingGuardian: false,
        message: helloToThem(about, words),
      }
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store, private" } })
}
