import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { AttendanceState, KnownPerson, PassInfo } from "@/lib/api-types"
import { ageGroup, came } from "@/lib/insights"
import { shortDay, weekday } from "@/lib/manila"
import { isOwnMark } from "@/lib/own-marks"
import { getPublicEvent, type PublicEvent } from "@/lib/public-events"

/**
 * Checking yourself in. Shared by the public routes and the server-rendered
 * check-in page, so both agree on what counts as open and who is already in.
 */

const notNow = (error: string) => NextResponse.json({ error, code: "NOT_OPEN" }, { status: 409 })

/** The event, if people can check themselves in to it right now. Otherwise a reply that says why not. */
export async function openForCheckIn(eventId: string): Promise<PublicEvent | NextResponse> {
  const event = await getPublicEvent(eventId)
  if (event === undefined) {
    return NextResponse.json(
      { error: "We couldn't load the event just now. Please tap again. If it still doesn't work, go to a leader at the door." },
      { status: 503 },
    )
  }
  if (!event) return notNow("We couldn't find that event. Scan the code at the door again.")
  if (event.mode === "retreat") return notNow("Retreats have their own sign-up. A leader will check you in at the door.")
  const when = `${weekday(event.day)}, ${shortDay(event.day)}`
  if (event.window === "upcoming") return notNow(`${event.name} is on ${when}. Check in when you get there.`)
  if (event.window === "over") return notNow(`${event.name} was on ${when}. If you were there, tell your leader and they'll add you.`)
  return event
}

interface MemberRow {
  id: string
  first_name: string
  last_name: string
  birthdate: string | null
}

export const lastInitial = (member: Pick<MemberRow, "last_name">) => {
  const letter = member.last_name.trim()[0]
  return letter ? `${letter.toUpperCase()}.` : ""
}

/**
 * What someone who only gave an email or a number may be told. No surname, no
 * photo. When they came in is for their pass, so not before the event has begun;
 * the lookup route doesn't answer about one that's over.
 */
export async function toKnownPeople(
  supabase: SupabaseClient,
  members: MemberRow[],
  event: Pick<PublicEvent, "id" | "window" | "doorsOpen"> | null,
): Promise<KnownPerson[]> {
  const stateOf = new Map<string, { state: AttendanceState; at: string | null }>()
  if (event && members.length > 0) {
    const { data, error } = await supabase
      .from("attendance")
      .select("member_id, status, checked_in_at, attended_at")
      .eq("event_id", event.id)
      .in("member_id", members.map((member) => member.id))
    if (error) throw new Error(error.message)
    for (const row of data ?? []) {
      const attended = came(row as { status?: string | null })
      stateOf.set(row.member_id as string, {
        state: attended ? "attended" : "registered",
        at: attended && event.window !== "upcoming" ? ((row.attended_at ?? row.checked_in_at) as string) : null,
      })
    }
  }
  return Promise.all(
    members.map(async (member) => {
      const { state, at } = stateOf.get(member.id) ?? { state: "none" as const, at: null }
      return {
        id: member.id,
        firstName: member.first_name,
        lastInitial: lastInitial(member),
        state,
        attendedAt: at,
        arrival: at && event ? await arrivalOf(supabase, event.id, at) : null,
        ...(at && event && (await isMine(event, member.id, at)) ? { mine: true as const } : {}),
      }
    }),
  )
}

/** How many had arrived by then, them included. */
async function arrivalOf(supabase: SupabaseClient, eventId: string, attendedAt: string): Promise<number | null> {
  const { count } = await supabase
    .from("attendance")
    .select("id", { count: "exact", head: true })
    .eq("event_id", eventId)
    .eq("status", "attended")
    .lte("attended_at", attendedAt)
  return count || null
}

/** Whether this browser may still take it back. */
const isMine = async (event: Pick<PublicEvent, "id" | "doorsOpen">, memberId: string, at: string): Promise<boolean> =>
  Boolean(event.doorsOpen) && (await isOwnMark(event.id, memberId, at))

/** What to print on someone's pass once they're in. */
export async function passFor(
  supabase: SupabaseClient,
  member: MemberRow,
  event: Pick<PublicEvent, "id" | "day" | "doorsOpen">,
  { at, already, firstTime = false }: { at: string; already: boolean; firstTime?: boolean },
): Promise<PassInfo> {
  return {
    memberId: member.id,
    firstName: member.first_name,
    lastInitial: lastInitial(member),
    attendedAt: at,
    already,
    arrival: await arrivalOf(supabase, event.id, at),
    group: ageGroup(member.birthdate, event.day),
    firstTime,
    mine: await isMine(event, member.id, at),
  }
}
