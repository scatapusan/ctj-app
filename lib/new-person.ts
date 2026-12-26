import type { SupabaseClient } from "@supabase/supabase-js"
import type { MaybeSame, Newcomer } from "@/lib/api-types"
import { fetchAll } from "@/lib/fetch-all"
import { isTheirBirthday } from "@/lib/imported"
import { came } from "@/lib/insights"
import { isMissing } from "@/lib/migrated"
import { numberKeys, shareNumber } from "@/lib/mobile"
import { fullName } from "@/lib/roster"
import { fold } from "@/lib/search"
import { cleanMemberInput, isUuid } from "@/lib/validate"

/**
 * Adding someone new without adding them twice.
 *
 * A visitor who came three months in a row used to become three visitors, each
 * looking like a one-time guest. That hid exactly the people worth following up,
 * and nothing in the app can join two records again.
 */

interface OnFile {
  id: string
  first_name: string
  last_name: string
  nickname: string | null
  birthdate: string | null
  contact_number: string | null
  emergency_contact_number: string | null
  is_guest: boolean | null
  created_at: string
  privacy_consent_at: string | null
}

const COLUMNS =
  "id, first_name, last_name, nickname, birthdate, contact_number, emergency_contact_number, is_guest, created_at, privacy_consent_at"

/** What has been typed about someone so far. */
export interface TypedPerson {
  firstName: string
  lastName: string
  nickname?: string | null
  birthdate?: string | null
  contactNumber?: string | null
  guardianNumber?: string | null
}

/** "Del Rosario", "DelRosario" and "delrosario" are one surname. */
const tight = (text: string | null | undefined) => fold(text ?? "").replace(/ /g, "")

/** "Cruz Jr." is Cruz, and a Jr. People put it in either box, or leave it out. */
const SUFFIX = /\s(jr|sr|ii|iii|iv)$/
const suffixOf = (...names: string[]) => names.map((name) => fold(name).match(SUFFIX)?.[1]).find(Boolean) ?? null
const without = (name: string) => fold(name).replace(SUFFIX, "")

/** How many letters to change, add or drop to get from one to the other. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

interface Named {
  first: string
  nickname?: string | null
}

const shareOne = (a: string[], b: string[]) => a.some((one) => b.includes(one))
const goesBy = ({ first, nickname }: Named) => [tight(first), tight(nickname)].filter(Boolean)

/** The same first name, or one is what the other is called: Joshua, "Josh". */
const sameFirst = (a: Named, b: Named) => shareOne(goesBy(a), goesBy(b))

/** Hannah and Hannah Grace. Not John Paul and John Mark, who are brothers. */
function startsTheOther(a: Named, b: Named): boolean {
  const [one, other] = [fold(a.first), fold(b.first)]
  return one.startsWith(`${other} `) || other.startsWith(`${one} `)
}

/** Mark and John Mark, Angela and Ma. Angela. */
function endsTheOther(a: Named, b: Named): boolean {
  const [one, other] = [fold(a.first), fold(b.first)]
  return one.endsWith(` ${other}`) || other.endsWith(` ${one}`)
}

/** Near enough to ask a leader about: Josh for Joshua, Jhoshua, Ana for Anna. Short names have to be closer. */
function nearly(a: Named, b: Named): boolean {
  const words = (named: Named) => [...goesBy(named), tight(fold(named.first).split(" ")[0])]
  return words(a).some((one) =>
    words(b).some((other) => {
      const shorter = Math.min(one.length, other.length)
      if (shorter >= 3 && (one.startsWith(other) || other.startsWith(one))) return true
      return lettersApart(one, other) <= (shorter <= 4 ? 1 : 2)
    }),
  )
}

/** One birthday with a slip in it: the day, the month or the year is off, and the other two are right. */
function oneMistakeApart(a: string, b: string): boolean {
  const [one, other] = [a.slice(0, 10).split("-"), b.slice(0, 10).split("-")]
  return one.filter((part, i) => part === other[i]).length >= 2
}

export interface Lookalike extends OnFile {
  /** Close enough that a leader should be asked. */
  alike: boolean
  /** Close enough to take for the same person without asking anyone. */
  same: boolean
  /** How much about them agrees, to put the likeliest first. */
  agreeing: number
}

type Known = Omit<OnFile, "id" | "is_guest">

/**
 * Compare someone on file with what was typed.
 *
 * `same` is for the public forms, where nobody is there to ask, so it is strict.
 * A second record is a nuisance. Taking someone for their brother is worse: he
 * is marked as here, and there's no way past it. Families share a phone and an
 * email, twins share a birthday, cousins share a name, so no two of those are
 * enough by themselves: the surname or the birthday has to fit as well.
 */
function compare(other: Known, typed: TypedPerson, { sameEmail = false } = {}): Pick<Lookalike, "alike" | "same" | "agreeing"> {
  const own = numberKeys(typed.contactNumber)
  const ownNumber = shareNumber(own, numberKeys(other.contact_number))
  const theirs = ownNumber || sameEmail
  // A child without a phone may give a parent's number in either box.
  const familyNumber = shareNumber([...own, ...numberKeys(typed.guardianNumber)], numberKeys(other.emergency_contact_number))

  const them = { first: without(typed.firstName), nickname: typed.nickname }
  const onFile = { first: without(other.first_name), nickname: other.nickname }
  const [typedSurname, surnameOnFile] = [without(typed.lastName), without(other.last_name)].map(tight)
  const surname = typedSurname === surnameOnFile
  // "M", or Santos for Santos-Reyes.
  const surnameFits = surname || typedSurname.startsWith(surnameOnFile) || surnameOnFile.startsWith(typedSurname)
  const first = sameFirst(them, onFile)
  const partly = startsTheOther(them, onFile)
  const half = endsTheOther(them, onFile)

  const agrees = Boolean(typed.birthdate && other.birthdate) && isTheirBirthday(typed.birthdate, { ...other, birthdate: other.birthdate! })
  const mayAgree = agrees || !typed.birthdate || !other.birthdate || oneMistakeApart(typed.birthdate, other.birthdate)
  // A father and son can share a whole name and a phone. And John Paul and John
  // Mark may both write only "John", and go by JP and JM.
  const suffixes = [suffixOf(typed.firstName, typed.lastName), suffixOf(other.first_name, other.last_name)]
  const nicknames = [tight(typed.nickname), tight(other.nickname)]
  const twoPeople = !agrees && (suffixes[0] !== suffixes[1] || (nicknames.every(Boolean) && nicknames[0] !== nicknames[1]))

  const same =
    (mayAgree && !twoPeople && ((theirs && surnameFits && (first || partly)) || (familyNumber && surname && first))) ||
    (agrees && ((theirs && first) || (surname && (first || partly || half))))
  const agreeing = Number(agrees) * 8 + Number(surname) * 4 + Number(first) * 2 + Number(theirs || familyNumber) - Number(!mayAgree) * 4
  return { same, agreeing, alike: same || ownNumber || (surname && (half || nearly(them, onFile))) }
}

/** Whether a record with the email someone has just typed is theirs, or somebody's in the family. */
export const isSamePerson = (other: Known, typed: TypedPerson) => compare(other, typed, { sameEmail: true }).same

/** People on file who may be this person already, the surest first. */
export async function findLookalikes(supabase: SupabaseClient, typed: TypedPerson): Promise<Lookalike[]> {
  const everyone = await fetchAll<OnFile>((from, to) =>
    supabase.from("members").select(COLUMNS).order("id").range(from, to).returns<OnFile[]>(),
  )
  return everyone
    .map((other) => ({ ...other, ...compare(other, typed) }))
    .filter((other) => other.alike)
    .sort((a, b) => Number(b.same) - Number(a.same) || b.agreeing - a.agreeing)
}

/** The same lookalikes, with where they were last seen, for a leader to recognize. */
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

/** Who on file someone a leader is typing in could be, the likeliest first. `values` is what's been typed, under the database's names. */
export async function maybeSame(supabase: SupabaseClient, values: Record<string, unknown>): Promise<MaybeSame[]> {
  try {
    const alike = await findLookalikes(supabase, {
      firstName: values.first_name as string,
      lastName: values.last_name as string,
      nickname: values.nickname as string | null,
      birthdate: values.birthdate as string | null,
      contactNumber: values.contact_number as string | null,
      guardianNumber: values.emergency_contact_number as string | null,
    })
    const lastSeen = await describeLookalikes(supabase, alike.map((person) => person.id))
    return alike.slice(0, 4).map((person) => ({
      memberId: person.id,
      name: fullName(person),
      nickname: person.nickname,
      lastSeen: lastSeen.get(person.id) ?? null,
    }))
  } catch (error) {
    // Not worth stopping the queue for: a duplicate can be tidied up later.
    console.error("lookalike check failed:", error)
    return []
  }
}

/**
 * The address a guest is filed under. It comes from an id made when the form
 * opened, so a retry after a dropped connection lands on the same person.
 */
export const guestEmail = (clientId: string) => `guest-${clientId}@guest.local`
export const isGuestEmail = (email: string) => email.endsWith("@guest.local")

/** Check who a leader typed in at a Lifeline. As at the door, a name is enough. */
export function readNewcomers(value: unknown): { newcomers: Newcomer[]; problem: string | null } {
  const newcomers: Newcomer[] = []
  for (const one of (Array.isArray(value) ? value : []) as Record<string, unknown>[]) {
    const { values, problem } = cleanMemberInput(one ?? {}, ["first_name", "last_name", "contact_number"])
    if (problem) return { newcomers, problem }
    if (!isUuid(one?.id) || !values.first_name || !values.last_name) return { newcomers, problem: "First and last name, please." }
    newcomers.push({ ...(values as Omit<Newcomer, "id">), id: one.id })
  }
  return { newcomers, problem: null }
}

/**
 * Put them on file, as guests. Their id comes from the form, so a second try
 * after a lost reply adds nobody, and whoever is on file under it stays as they
 * are. Gives back the ids of whoever is new.
 */
export async function putOnFile(supabase: SupabaseClient, newcomers: Newcomer[]): Promise<string[]> {
  if (newcomers.length === 0) return []
  const { data, error } = await supabase
    .from("members")
    .upsert(
      newcomers.map((one) => ({ ...one, email: guestEmail(one.id), is_guest: true })),
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select("id")
  if (error) throw new Error(error.message)
  return data.map((one) => one.id as string)
}

/** Who brought them, if the column is there yet. */
export async function saveInvitedBy(supabase: SupabaseClient, memberId: string, invitedBy: string | null): Promise<void> {
  if (!invitedBy) return
  const { error } = await supabase.from("members").update({ invited_by: invitedBy.slice(0, 120) }).eq("id", memberId)
  if (error && !isMissing(error)) console.error("invited_by error:", error.message)
}
