import { NextResponse } from "next/server"
import { toKnownPeople } from "@/lib/check-in"
import { fetchAll } from "@/lib/fetch-all"
import { mobileKey } from "@/lib/mobile"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { peekThrottle, throttle, tooMany } from "@/lib/throttle"
import { isEmail, isUuid } from "@/lib/validate"

interface Found {
  id: string
  first_name: string
  last_name: string
  birthdate: string | null
  is_youth_ya_core: boolean
}

const COLUMNS = "id, first_name, last_name, birthdate, is_youth_ya_core"

/**
 * "Do you know me?" by email or mobile number.
 *
 * Whoever asks has proven nothing, so the answer is a first name and a last
 * initial. It used to include the full name and a working link to the person's
 * photo: a stranger with a teenager's email could see their face.
 *
 * Limits count MISSES. Everyone at an event shares the church Wi-Fi, so the old
 * limit of twenty lookups a minute turned away the twenty-first person in the
 * room, while someone testing a list of emails produces nothing but misses.
 *
 * POST { query, eventId?, memberId? } -> { people, registration }
 *
 * `memberId` picks one of several people on the same number, and only works
 * with the number that found them.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request)
  const busy = rateLimit(`lookup:${ip}`, 150, 60_000)
  if (!busy.ok) return tooMany(busy, "lookups")

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const query = typeof body.query === "string" ? body.query.trim() : ""
  const eventId = isUuid(body.eventId) ? body.eventId : null
  const email = query.toLowerCase()
  const mobile = mobileKey(query)
  if (!isEmail(email) && !mobile) {
    return NextResponse.json({ error: "Type your email, or your mobile number like 0917 123 4567." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const misses = { scope: "lookup-miss", id: ip, limit: 30, windowSeconds: 60 }
  const allowed = await peekThrottle(supabase, misses)
  if (!allowed.ok) return tooMany(allowed, "lookups")

  try {
    let members: Found[]
    if (isEmail(email)) {
      const { data, error } = await supabase.from("members").select(COLUMNS).eq("email", email).maybeSingle<Found>()
      if (error) throw new Error(error.message)
      members = data ? [data] : []
    } else {
      // Numbers are typed every which way, so narrow by the last four digits
      // and compare properly here. Siblings often share a parent's number.
      const near = await fetchAll<Found & { contact_number: string }>((from, to) =>
        supabase
          .from("members")
          .select(`${COLUMNS}, contact_number`)
          .ilike("contact_number", `%${mobile!.slice(-4)}%`)
          .order("id")
          .range(from, to)
          .returns<(Found & { contact_number: string })[]>(),
      )
      members = near.filter((member) => mobileKey(member.contact_number) === mobile).slice(0, 6)
    }

    if (isUuid(body.memberId)) members = members.filter((member) => member.id === body.memberId)

    if (members.length === 0) {
      await throttle(supabase, misses)
      return NextResponse.json({ people: [], registration: null })
    }

    // The retreat form needs to know what was already answered, never the
    // answers themselves: whether there's a photo and a guardian, not whose.
    let registration: Record<string, unknown> | null = null
    if (eventId && members.length === 1) {
      const { data: row } = await supabase
        .from("attendance")
        .select("category, is_core, baby_photo_url, guardian_contact")
        .eq("member_id", members[0].id)
        .eq("event_id", eventId)
        .maybeSingle()
      if (row) {
        registration = {
          category: row.category ?? null,
          is_core: row.is_core === true,
          has_baby_photo: Boolean(row.baby_photo_url),
          has_guardian: Boolean(row.guardian_contact),
        }
      }
    }

    const people = await toKnownPeople(supabase, members, eventId)
    return NextResponse.json({
      // `core` only pre-selects an option on the retreat form.
      people: people.map((person, i) => ({ ...person, core: members[i].is_youth_ya_core === true })),
      registration,
    })
  } catch (error) {
    console.error("lookup error:", error)
    return NextResponse.json({ error: "Couldn't look you up just now. Please try again." }, { status: 500 })
  }
}
