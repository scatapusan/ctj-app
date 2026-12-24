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
  const me = (leader?.first_name as string | undefined) ?? "ang leader"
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
          `Magandang araw po! Si ${me} po ito, youth leader sa CTJCC Marikina. ` +
          (about === "welcome"
            ? `Nakasama po namin si ${name} sa Youth & YA fellowship, at gusto lang po naming magpakilala.`
            : about === "birthday"
              ? `Maligayang kaarawan po kay ${name} mula sa amin sa CTJ!`
              : `Naalala lang po namin si ${name}. Kumusta po siya?`) +
          (nextLine && about !== "birthday" ? ` Sa ${nextLine} po ang susunod naming fellowship.` : "") +
          ` Kung may tanong po kayo, i-message n'yo lang po ako. Salamat po!`,
      }
    : {
        who: "self",
        name,
        number: member.contact_number ? formatMobile(member.contact_number as string) : null,
        missingGuardian: false,
        message:
          about === "welcome"
            ? `Hi ${name}! Si ${me} 'to ng CTJ Youth & YA. Salamat sa pagpunta, masaya kami na nakasama ka! Kumusta naman ang experience mo?` +
              (nextLine ? ` Sa ${nextLine} ang susunod. Kita-kits!` : "")
            : about === "birthday"
              ? `Happy birthday, ${name}! Masaya kami na kasama ka namin sa CTJ. Ipinagdarasal ka namin ngayon.`
              : `Hi ${name}! Si ${me} 'to ng CTJ. Naalala ka namin. Kumusta ka na? Walang pressure ha, gusto lang naming malaman kung okay ka.` +
                (nextLine ? ` May fellowship ulit sa ${nextLine}.` : ""),
      }
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store, private" } })
}
