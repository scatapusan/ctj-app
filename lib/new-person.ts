import type { SupabaseClient } from "@supabase/supabase-js"
import type { MaybeSame } from "@/lib/api-types"
import { fetchAll } from "@/lib/fetch-all"
import { came } from "@/lib/insights"
import { isMissing } from "@/lib/migrated"
import { mobileKey } from "@/lib/mobile"
import { fold } from "@/lib/search"

/**
 * Adding someone new without adding them twice.
 *
 * A visitor who came three months in a row used to become three visitors, each
 * looking like a one-time guest. That hid exactly the people worth following up.
 */

interface Candidate {
  id: string
  first_name: string
  last_name: string
  nickname: string | null
  contact_number: string | null
  is_guest: boolean | null
}

/** People on file who share a mobile number, or a first and last name. */
export async function findLookalikes(
  supabase: SupabaseClient,
  person: { firstName: string; lastName: string; contactNumber?: string | null },
): Promise<(Candidate & { sameMobile: boolean; sameName: boolean })[]> {
  const key = mobileKey(person.contactNumber)
  const name = fold(`${person.firstName} ${person.lastName}`)
  const everyone = await fetchAll<Candidate>((from, to) =>
    supabase
      .from("members")
      .select("id, first_name, last_name, nickname, contact_number, is_guest")
      .order("id")
      .range(from, to)
      .returns<Candidate[]>(),
  )
  return everyone
    .map((other) => ({
      ...other,
      sameMobile: key !== null && mobileKey(other.contact_number) === key,
      sameName: fold(`${other.first_name} ${other.last_name}`) === name,
    }))
    .filter((other) => other.sameMobile || other.sameName)
}

/** The same lookalikes, with where they were last seen, for a leader to recognise. */
export async function describeLookalikes(supabase: SupabaseClient, ids: string[]): Promise<Map<string, MaybeSame["lastSeen"]>> {
  const seen = new Map<string, MaybeSame["lastSeen"]>()
  if (ids.length === 0) return seen
  const [{ data: rows }, { data: events }] = await Promise.all([
    supabase.from("attendance").select("member_id, event_id, status").in("member_id", ids),
    supabase.from("events").select("id, name, event_date"),
  ])
  const eventById = new Map((events ?? []).map((event) => [event.id as string, event]))
  for (const row of rows ?? []) {
    const event = eventById.get(row.event_id as string)
    if (!event || !came(row as { status?: string | null })) continue
    const day = String(event.event_date).slice(0, 10)
    const current = seen.get(row.member_id as string)
    if (!current || day > current.day) seen.set(row.member_id as string, { name: event.name as string, day })
  }
  return seen
}

/**
 * The address a guest is filed under. It comes from an id made when the form
 * opened, so a retry after a dropped connection lands on the same person.
 */
export const guestEmail = (clientId: string) => `guest-${clientId}@guest.local`
export const isGuestEmail = (email: string) => email.endsWith("@guest.local")

/** Who brought them, if the column is there yet. */
export async function saveInvitedBy(supabase: SupabaseClient, memberId: string, invitedBy: string | null): Promise<void> {
  if (!invitedBy) return
  const { error } = await supabase.from("members").update({ invited_by: invitedBy.slice(0, 120) }).eq("id", memberId)
  if (error && !isMissing(error)) console.error("invited_by error:", error.message)
}
