import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { toKnownPeople } from "@/lib/check-in"
import { countInRoom, moreThanARoom, peekRoom } from "@/lib/full-room"
import { numberKeys, numberProblem, shareNumber } from "@/lib/mobile"
import { getPublicEvent, type PublicEvent } from "@/lib/public-events"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isEmail, isUuid } from "@/lib/validate"

interface Found {
  id: string
  first_name: string
  last_name: string
  birthdate: string | null
  is_youth_ya_core: boolean
}

const COLUMNS = "id, first_name, last_name, birthdate, is_youth_ya_core"

/** People on one number. A family fits, and a number everybody uses doesn't hand out everybody. */
const MOST = 6

/** Lookups that found nobody. Forty first-timers make a hundred and twenty, in the few minutes that it takes to type them. */
const MISSES = { scope: "lookup-miss", limit: 100, windowSeconds: 60, aDay: 500 }

/**
 * "Do you know me?" by email or cellphone number.
 *
 * Whoever asks has proven nothing, so the answer is a first name and a last
 * initial, never a surname or a photo. A stranger may know a teenager's email.
 *
 * Limits count MISSES. Everyone at an event shares the church Wi-Fi, so counting
 * every lookup would turn away the twenty-first person in the room, while
 * someone testing a list of emails produces nothing but misses.
 *
 * POST { query, eventId?, memberId? } -> { people, registration }
 *
 * `memberId` picks one of several people on the same number, and only works
 * with the number that found them.
 */
export async function POST(request: Request) {
  const refused = moreThanARoom(request, "lookup")
  if (refused) return refused

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const query = typeof body.query === "string" ? body.query.trim() : ""
  const email = query.toLowerCase()
  // Any number we'd accept on a form: a parent's may be a house phone, and people come home from abroad.
  const numbers = numberProblem(query) === null ? numberKeys(query) : []
  if (!isEmail(email) && numbers.length === 0) {
    return NextResponse.json({ error: "Type your email, or your cellphone number like 0917 123 4567." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  const tooMany = await peekRoom(supabase, request, MISSES)
  if (tooMany) return tooMany

  try {
    let members = isEmail(email) ? await findByEmail(supabase, email) : await findByNumber(supabase, numbers[0])
    if (isUuid(body.memberId)) members = members.filter((member) => member.id === body.memberId)
    if (members.length === 0) {
      await countInRoom(supabase, request, MISSES)
      return NextResponse.json({ people: [], registration: null })
    }

    const event = isUuid(body.eventId) ? await eventToTellAbout(body.eventId) : null
    const retreat = event?.mode === "retreat" ? event : null
    // The retreat form starts on Core for whoever is. Only when a leader is signed in there: a stranger could find out who leads.
    const [people, asker] = await Promise.all([toKnownPeople(supabase, members, event), retreat && requireRole("admin", "core")])
    return NextResponse.json({
      people: people.map((person, i) => ({ ...person, core: asker?.ok === true && members[i].is_youth_ya_core === true })),
      registration: retreat && members.length === 1 ? await signUpOf(supabase, retreat.id, members[0].id) : null,
    })
  } catch (error) {
    console.error("lookup error:", error)
    return NextResponse.json({ error: "Couldn't look you up just now. Please try again." }, { status: 500 })
  }
}

async function findByEmail(supabase: SupabaseClient, email: string): Promise<Found[]> {
  const { data, error } = await supabase.from("members").select(COLUMNS).eq("email", email).returns<Found[]>()
  if (error) throw new Error(error.message)
  return data
}

/**
 * Everyone who has this number, or whose parent or guardian has it: a child
 * without a phone gives theirs, and types it again next month.
 *
 * Numbers are saved the way people wrote them, two in one box included. So the
 * database is asked for the last digits with anything in between, and what comes
 * back is compared properly here.
 */
async function findByNumber(supabase: SupabaseClient, number: string): Promise<Found[]> {
  const pattern = `%${[...number.slice(-7)].join("%")}%`
  const whoHasIt = async (column: "contact_number" | "emergency_contact_number") => {
    const { data, error } = await supabase
      .from("members")
      .select(`${COLUMNS}, ${column}`)
      .ilike(column, pattern)
      .order("id")
      .returns<(Found & Record<typeof column, string>)[]>()
    if (error) throw new Error(error.message)
    return data.filter((member) => shareNumber([number], numberKeys(member[column])))
  }
  const [own, theirParents] = await Promise.all([whoHasIt("contact_number"), whoHasIt("emergency_contact_number")])
  const found = new Map([...own, ...theirParents].map((member) => [member.id, member]))
  return [...found.values()].slice(0, MOST)
}

/**
 * The event, if there's still something to do about it. A hidden or finished one
 * is treated as no event at all: with only an email, anyone could have read when
 * a fourteen-year-old arrived, month after month.
 *
 * Leaders can still add someone to a retreat that's over, and the form they use
 * asks here.
 */
async function eventToTellAbout(id: string): Promise<PublicEvent | null> {
  const event = await getPublicEvent(id)
  if (event === undefined) throw new Error("the event couldn't be loaded")
  if (event?.window !== "over") return event
  return event.mode === "retreat" && (await requireRole("admin", "core")).ok ? event : null
}

/**
 * What's already been answered for a retreat, never the answers themselves:
 * whether there's a photo and a guardian, not whose.
 */
async function signUpOf(supabase: SupabaseClient, eventId: string, memberId: string) {
  const { data: row, error } = await supabase
    .from("attendance")
    .select("category, is_core, baby_photo_url, guardian_contact")
    .eq("member_id", memberId)
    .eq("event_id", eventId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  return (
    row && {
      category: row.category ?? null,
      is_core: row.is_core === true,
      has_baby_photo: Boolean(row.baby_photo_url),
      has_guardian: Boolean(row.guardian_contact),
    }
  )
}
