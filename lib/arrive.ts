import type { SupabaseClient } from "@supabase/supabase-js"

export interface Arrival {
  attendanceId: string
  /** When they came in: just now, or the first time if they were in already. */
  at: string
  /** They were in before this. */
  already: boolean
}

export class ArrivalFailed extends Error {
  constructor(
    message: string,
    /** The database's own, e.g. 23503 when the person has been deleted, or NOT_SIGNED_UP. */
    readonly code?: string,
  ) {
    super(message)
    this.name = "ArrivalFailed"
  }
}

/**
 * Put someone down as here. Every way in goes through this one: checking
 * yourself in, the "I'm new here" card, and a leader's tap.
 *
 * There were three copies. One of them took anybody with a row for somebody who
 * was in, so people who had said "I'm coming" got a pass that said PRESENT while
 * the list never had them.
 *
 * Doing it twice is fine: the first time stands. It throws when the database
 * doesn't answer, because "you're in" has to be true.
 */
export async function arrive(
  supabase: SupabaseClient,
  { eventId, memberId, at, signedUpOnly = false }: {
    eventId: string
    memberId: string
    at: string
    /** For a retreat: its list comes from its own form, so nobody can be put on it with a tap. */
    signedUpOnly?: boolean
  },
): Promise<Arrival> {
  if (!signedUpOnly) {
    const { data: made, error: insertError } = await supabase
      .from("attendance")
      .insert({ event_id: eventId, member_id: memberId, checked_in_at: at, attended_at: at })
      .select("id")
      .maybeSingle()
    if (made) return { attendanceId: made.id as string, at, already: false }
    if (insertError && insertError.code !== "23505") throw new ArrivalFailed(insertError.message, insertError.code)
  }

  // There's a row already. If it was only a sign-up, they've now arrived.
  const { data: flipped, error: flipError } = await supabase
    .from("attendance")
    .update({ status: "attended", attended_at: at })
    .eq("event_id", eventId)
    .eq("member_id", memberId)
    .eq("status", "registered")
    .select("id")
    .maybeSingle()
  if (flipError) throw new ArrivalFailed(flipError.message, flipError.code)
  if (flipped) return { attendanceId: flipped.id as string, at, already: false }

  const { data: row, error: readError } = await supabase
    .from("attendance")
    .select("id, checked_in_at, attended_at")
    .eq("event_id", eventId)
    .eq("member_id", memberId)
    .maybeSingle()
  if (readError) throw new ArrivalFailed(readError.message, readError.code)
  if (!row && signedUpOnly) throw new ArrivalFailed("they haven't signed up", "NOT_SIGNED_UP")
  // Undone by a leader in the last instant. Asking them to tap again is the honest answer.
  if (!row) throw new ArrivalFailed("the row went away while it was being marked")
  return { attendanceId: row.id as string, at: (row.attended_at ?? row.checked_in_at) as string, already: true }
}

interface Marked {
  id: string
  checked_in_at: string
  attended_at: string | null
}

/**
 * Take a mark back, as if it had never been made. Resolves to whether they're
 * still signed up.
 *
 * A row made by the mark itself has the same time twice, and one made by a
 * sign-up or "I'm coming" is older. If they weren't on the list before, there's
 * nothing to go back to: the row itself is the mistake. Left as "registered", it
 * told people that they were checked in when they weren't.
 */
export async function takeBack(supabase: SupabaseClient, row: Marked, { retreat = false } = {}): Promise<boolean> {
  const signedUpFirst =
    retreat || Math.abs(new Date(row.attended_at ?? row.checked_in_at).getTime() - new Date(row.checked_in_at).getTime()) > 5000
  const { error } = signedUpFirst
    ? // Back to the sign-up list, with every answer they gave untouched.
      await supabase.from("attendance").update({ status: "registered", attended_at: null }).eq("id", row.id).eq("status", "attended")
    : await supabase.from("attendance").delete().eq("id", row.id)
  if (error) throw new Error(error.message)
  return signedUpFirst
}
