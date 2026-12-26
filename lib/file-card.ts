import crypto from "node:crypto"
import type { SupabaseClient } from "@supabase/supabase-js"
import { findLookalikes, guestEmail, isSamePerson } from "@/lib/new-person"
import { fold } from "@/lib/search"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import type { Member } from "@/lib/types"

/** What someone new filled in, at the door or for a retreat. */
export interface Card {
  /** Made with the form. Nobody else knows it, so it says which card this is. */
  clientId: string
  /** Empty when they didn't give one. They're filed as a guest then. */
  email: string
  /** What they typed, tidied up, by column. */
  values: Record<string, unknown>
  /** To recognize them by. A child without a phone has no other number. */
  guardianNumber: string | null
  /** For a new record only: a photo, a PIN. */
  extras?: Record<string, unknown>
}

export interface Filed {
  member: Member
  /**
   * new    they weren't on file. Now they are, with a row for the event
   * again  this same card, sent before: only the reply got lost
   * known  on file from before. A number is enough to find someone with, not to
   *        change their details, so their record is still as it was
   */
  how: "new" | "again" | "known"
}

/**
 * Cards from one address. Anyone can say that they're new, and then they're on
 * file. So a room full of first-timers who all tap twice gets through, and a
 * script that makes people up is stopped the same day.
 */
export const CARDS = { scope: "register", limit: 300, windowSeconds: 10 * 60, aDay: 500 }

/**
 * Find whoever filled in this card, or put them on file.
 *
 * The card at the door and the retreat's form both come through here, so nobody
 * ends up with two records, or with somebody else's. Returns null when the
 * email is another person's. Throws when the database doesn't answer.
 */
export async function fileCard(
  supabase: SupabaseClient,
  { clientId, email, values, guardianNumber, extras }: Card,
  /** For register_and_checkin, as it is. Without a status they're here now. */
  event: { p_event_id: string; p_status?: "registered"; p_retreat?: object },
): Promise<Filed | null> {
  const firstName = values.first_name as string

  const typed = {
    firstName,
    lastName: values.last_name as string,
    nickname: values.nickname as string | null,
    birthdate: values.birthdate as string | null,
    contactNumber: values.contact_number as string | null,
    guardianNumber,
  }

  // Made from the card and the name on it. Sent again, it finds the same person.
  // Under another name it's the next one, on a phone that was handed over.
  let guest = guestEmail(idFor(clientId, firstName))
  let sentBefore = await findMember(supabase, "email", guest)
  if (sentBefore && !isSamePerson(sentBefore, typed)) {
    // And that one has the same first name.
    guest = guestEmail(idFor(clientId, `${firstName} ${typed.lastName} ${typed.birthdate}`))
    sentBefore = await findMember(supabase, "email", guest)
  }
  if (sentBefore) return save(sentBefore.id)
  const filedUnder = email || guest

  // Have they been here before, as a guest or under another email?
  const lookalikes = await findLookalikes(supabase, typed).catch((error) => {
    // A possible duplicate is easier to fix later than a queue is now.
    console.error("returning guest check failed:", error)
    return []
  })
  const known = lookalikes.find((other) => other.same)
  if (known) return onFile(await findMember(supabase, "id", known.id))

  const { data, error } = await supabase.rpc("register_and_checkin", {
    p_member: { ...values, ...extras, email: filedUnder, is_guest: !email },
    ...event,
  })
  if (error?.code === "23505") {
    // Sent twice at the same moment, or an email somebody else has.
    const existing = await findMember(supabase, "email", filedUnder)
    return existing && isSamePerson(existing, typed) ? onFile(existing) : null
  }
  if (error) throw new Error(error.message)
  return { member: (Array.isArray(data) ? data[0] : data) as Member, how: "new" }

  /**
   * On the record this card made. They may have fixed a typo since, so what they
   * say now is what we keep. A box left empty this time erases nothing: the
   * retreat's form doesn't ask for everything the one at the door did.
   */
  async function save(id: string): Promise<Filed | null> {
    const filledIn = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== null))
    const write = (row: object) => supabase.from("members").update(row).eq("id", id)
    if (email) {
      // Not on a leader's record. Sign-in codes go to that address, so only an
      // admin sets it. Asked of the database in the same breath as the change.
      const { data, error } = await write({ ...filledIn, email, is_guest: false })
        .eq("is_admin", false)
        .eq("is_youth_ya_core", false)
        .select(MEMBER_COLUMNS)
        .maybeSingle<Member>()
      // They've added an email now, and it's somebody else's.
      if (error?.code === "23505") return null
      if (error) throw new Error(error.message)
      if (data) return { member: data, how: "again" }
    }
    const { data, error } = await write(filledIn).select(MEMBER_COLUMNS).single<Member>()
    if (error) throw new Error(error.message)
    return { member: data, how: "again" }
  }

  async function onFile(member: Member | null): Promise<Filed | null> {
    if (!member) throw new Error("the person we found has gone")
    return madeByThisCard(member) ? save(member.id) : { member, how: "known" }
  }

  /**
   * Under an email there's no card in the address to go by. So: made under that
   * email in the last hours, not touched since, and with the same birthday and
   * number. Those two are what choosing a PIN takes, and whoever has them could
   * change the record anyway. Without a number of their own it's their parent's.
   */
  function madeByThisCard(member: Member): boolean {
    const same = (field: keyof Member) => (member[field] ?? null) === (values[field] ?? null)
    return (
      member.email === filedUnder &&
      member.updated_at === member.created_at &&
      Date.now() - new Date(member.created_at).getTime() < 12 * 60 * 60_000 &&
      member.birthdate !== null &&
      same("birthdate") &&
      same("contact_number") &&
      (member.contact_number !== null || same("emergency_contact_number"))
    )
  }
}

/** Null when there's nobody. Throws when the database doesn't answer. */
export async function findMember(supabase: SupabaseClient, by: "id" | "email", value: string): Promise<Member | null> {
  const { data, error } = await supabase.from("members").select(MEMBER_COLUMNS).eq(by, value).maybeSingle<Member>()
  if (error) throw new Error(error.message)
  return data
}

/** The same every time for the same name on the same card. */
function idFor(clientId: string, name: string): string {
  return crypto.createHash("sha256").update(`${clientId} ${fold(name)}`).digest("hex").slice(0, 32)
}
