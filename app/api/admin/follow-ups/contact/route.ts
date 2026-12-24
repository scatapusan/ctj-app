import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import type { ContactResponse } from "@/lib/api-types"
import { whenLong, whenShort } from "@/lib/event-texts"
import { treatAsMinor } from "@/lib/insights"
import { manilaDay } from "@/lib/manila"
import { formatMobile } from "@/lib/mobile"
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
  const about = params.get("about")
  if (!isUuid(memberId)) return NextResponse.json({ error: "Who?" }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const today = manilaDay()
  const [{ data: member, error }, { data: leader }, { data: registrations }, { data: events }] = await Promise.all([
    supabase
      .from("members")
      .select("first_name, nickname, birthdate, contact_number, emergency_contact_name, emergency_contact_number")
      .eq("id", memberId)
      .maybeSingle(),
    supabase.from("members").select("first_name").eq("id", guard.session.memberId).maybeSingle(),
    supabase
      .from("attendance")
      .select("guardian_name, guardian_contact, checked_in_at")
      .eq("member_id", memberId)
      .not("guardian_contact", "is", null)
      .order("checked_in_at", { ascending: false })
      .limit(1),
    supabase
      .from("events")
      .select("name, event_date")
      .eq("is_active", true)
      .gt("event_date", today)
      .order("event_date", { ascending: true })
      .limit(1),
  ])
  if (error) {
    console.error("contact read error:", error.message)
    return NextResponse.json({ error: "Couldn't load that. Please try again." }, { status: 500 })
  }
  if (!member) return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })

  const minor = treatAsMinor(member.birthdate as string | null)
  const name = (member.nickname || member.first_name) as string
  const me = (leader?.first_name as string | undefined) ?? "a leader"
  const next = events?.[0]
  const nextDay = next ? String(next.event_date).slice(0, 10) : null
  const nextLine = nextDay ? (minor ? whenLong(nextDay) : whenShort(nextDay)) : null

  const guardianName = (member.emergency_contact_name ?? registrations?.[0]?.guardian_name ?? null) as string | null
  const guardianNumber = (member.emergency_contact_number ?? registrations?.[0]?.guardian_contact ?? null) as string | null

  const response: ContactResponse = minor
    ? {
        who: "guardian",
        name: guardianName,
        number: guardianNumber ? formatMobile(guardianNumber) : null,
        missingGuardian: !guardianNumber,
        message:
          `Good day po! This is ${me} from the youth ministry of CTJCC Marikina. ` +
          (about === "welcome"
            ? `${name} joined our Youth & YA fellowship, and we just wanted to introduce ourselves.`
            : about === "birthday"
              ? `Happy birthday to ${name} from all of us at CTJ!`
              : `We were thinking of ${name}. How are they doing?`) +
          (nextLine && about !== "birthday" ? ` Our next fellowship is on ${nextLine}.` : "") +
          ` If you have any questions, please message me po. Thank you!`,
      }
    : {
        who: "self",
        name,
        number: member.contact_number ? formatMobile(member.contact_number as string) : null,
        missingGuardian: false,
        message:
          about === "welcome"
            ? `Hi ${name}! This is ${me} from CTJ Youth & YA. Thank you for coming, we're so glad you were with us! How was it for you?` +
              (nextLine ? ` The next one is on ${nextLine}. Hope to see you there!` : "")
            : about === "birthday"
              ? `Happy birthday, ${name}! We're glad you're part of CTJ. We're praying for you today.`
              : `Hi ${name}! This is ${me} from CTJ. We were thinking of you. How have you been? No pressure, we'd just love to hear how you're doing.` +
                (nextLine ? ` We're having another fellowship on ${nextLine}.` : ""),
      }
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store, private" } })
}
