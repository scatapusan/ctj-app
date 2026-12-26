import crypto from "node:crypto"
import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { afterResponse } from "@/lib/after-response"
import { addDays, daysBetween, manilaDay, manilaDayStart } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { problemWith, soundsSerious, tidy } from "@/lib/prayer-words"
import type { Audience, LeaderPrayer, MyPrayer, Place, PrayerKey, PrayerKind, PrayersWaiting, Reason, WallPrayer } from "@/lib/prayer-types"
import { getClientIp } from "@/lib/rate-limit"
import { throttle } from "@/lib/throttle"

/**
 * Praying together, without names. Server only.
 *
 * Nobody may be able to find out who wrote a prayer: not the leaders, and not us.
 * People were promised that, and some of them are children. So the public routes
 * never look at a cookie, no id goes in an address where a log would keep it, and
 * nothing is stored or logged about when one came in, or from where. Only the day.
 */

/** A prayer goes away this long after its last word. */
const DAYS_KEPT = 30
export const lastDayFrom = (day: string) => addDays(day, DAYS_KEPT)

interface UpdateRow {
  id: string
  prayer_id: string
  words: string
  answered: boolean
  place: Place
  read_by: string | null
  written_on: string
}

interface PrayerRow {
  id: string
  kind: PrayerKind
  words: string
  audience: Audience
  place: Place
  reason: Reason | null
  from_leaders: boolean
  key_hash: string
  prayed: number
  read_by: string | null
  written_on: string
  last_day: string
}

export interface PrayerRecord extends PrayerRow {
  /** Oldest first. */
  updates: UpdateRow[]
}

/** What the server keeps of a phone's key. The key is random and long, so nothing more is needed. */
export const fingerprint = (key: string) => crypto.createHash("sha256").update(key).digest("hex")

/** What someone sent, the way it's kept, and what's wrong with it if anything is. */
export function readWords(sent: unknown): { words: string; problem: string | null } {
  const words = tidy(typeof sent === "string" ? sent : "")
  return { words, problem: problemWith(words) }
}

/** Only the code: the database's own words can hold what someone wrote. */
export function logProblem(what: string, error: unknown) {
  console.error(`prayers: couldn't ${what}:`, (error as { code?: string } | null)?.code ?? "no code")
}

const NOT_YET = "Praying together isn't switched on yet, so nothing was sent."
/** The answer when something couldn't be saved. `error` is the database's. */
export function notSaved(what: string, error: { code?: string } | null): NextResponse {
  if (isMissing(error)) return NextResponse.json({ error: NOT_YET }, { status: 409 })
  logProblem(what, error)
  return NextResponse.json({ error: "That didn't work. Please try again." }, { status: 500 })
}

/** On one day nobody knows which came first, and we don't want to. That God answered is the last word. */
const inOrder = (a: UpdateRow, b: UpdateRow) =>
  a.written_on.localeCompare(b.written_on) || Number(a.answered) - Number(b.answered) || a.id.localeCompare(b.id)

export const forgetOld = (supabase: SupabaseClient) => afterResponse(async () => supabase.from("prayers").delete().lt("last_day", manilaDay()))

/** Every prayer that's still here. All of them at once, so the database's log can't show which one a phone asked for. */
export async function loadPrayers(supabase: SupabaseClient): Promise<{ enabled: boolean; today: string; prayers: PrayerRecord[] }> {
  const today = manilaDay()
  const [prayers, updates] = await Promise.all([
    supabase.from("prayers").select("*").order("written_on", { ascending: false }).limit(1000).returns<PrayerRow[]>(),
    supabase.from("prayer_updates").select("*").order("written_on", { ascending: false }).limit(1000).returns<UpdateRow[]>(),
  ])
  const error = prayers.error ?? updates.error
  if (isMissing(error)) return { enabled: false, today, prayers: [] }
  if (error) throw error
  const here = prayers.data!.filter((row) => row.last_day >= today)
  if (here.length < prayers.data!.length) forgetOld(supabase)
  return {
    enabled: true,
    today,
    prayers: here.map((row) => ({ ...row, updates: updates.data!.filter((one) => one.prayer_id === row.id).sort(inOrder) })),
  }
}

/** One of them, for a leader who's changing it. Null when it's gone. */
export async function findPrayer(supabase: SupabaseClient, id: string): Promise<PrayerRecord | null> {
  return (await loadPrayers(supabase)).prayers.find((prayer) => prayer.id === id) ?? null
}

const said = ({ words, answered, written_on: day }: UpdateRow) => ({ words, answered, day })

/** What leaders wrote stays on top this long. */
const DAYS_ON_TOP = 7

/** Newest day first. Within a day it's by their random ids, because the order would say who was first. */
export function wallOf(prayers: PrayerRecord[], today: string): WallPrayer[] {
  const wall = prayers
    .filter((one) => one.place === "wall")
    .map(({ id, kind, words, written_on: day, from_leaders: fromLeaders, updates }): WallPrayer => ({
      id,
      kind,
      words,
      day,
      fromLeaders,
      updates: updates.filter((one) => one.place === "wall").map(said),
    }))
  const lastWord = ({ day, updates }: WallPrayer) => updates.at(-1)?.day ?? day
  const onTop = (one: WallPrayer) => Number(one.fromLeaders && daysBetween(lastWord(one), today) < DAYS_ON_TOP)
  return wall.sort((a, b) => onTop(b) - onTop(a) || lastWord(b).localeCompare(lastWord(a)) || a.id.localeCompare(b.id))
}

/** The ones these keys open. A wrong key and a prayer that's gone look the same. */
export function openedBy(keys: PrayerKey[], prayers: PrayerRecord[]): MyPrayer[] {
  const fingerprints = new Map(keys.map(({ id, key }) => [id, fingerprint(key)]))
  return prayers
    .filter((one) => fingerprints.get(one.id) === one.key_hash)
    .map(({ id, kind, words, written_on: day, audience, place, reason, prayed, updates }) => ({
      id,
      kind,
      words,
      day,
      audience,
      place,
      reason,
      prayed,
      updates: updates.map((one) => ({ ...said(one), place: one.place })),
    }))
}

/** What nobody has read yet: the prayer itself, its updates, or both. */
const unread = (prayer: PrayerRecord) => [prayer, ...prayer.updates].filter((one) => one.place === "waiting")
const seemsSerious = (prayer: PrayerRecord) => unread(prayer).some((one) => soundsSerious(one.words))

/** `names` has the first names of the leaders who read them. */
export const forLeaders = (prayer: PrayerRecord, names: Map<string, string>): LeaderPrayer => {
  const nameOf = (id: string | null) => names.get(id ?? "") ?? null
  const { id, kind, words, written_on: day, audience, place, reason, from_leaders: fromLeaders, read_by, updates } = prayer
  return {
    id,
    kind,
    words,
    day,
    audience,
    place,
    reason,
    fromLeaders,
    readBy: nameOf(read_by),
    serious: seemsSerious(prayer),
    updates: updates.map((one) => ({ ...said(one), id: one.id, place: one.place, readBy: nameOf(one.read_by) })),
  }
}

export function countWaiting(prayers: PrayerRecord[]): PrayersWaiting {
  const waiting = prayers.filter((prayer) => unread(prayer).length > 0)
  return { waiting: waiting.length, serious: waiting.some(seemsSerious) }
}

// ---- Rough limits --------------------------------------------------------------------

/** So that one bored kid can't bury the leaders. A whole hall shares one address. */
const FROM_ONE_PHONE = 15
const FROM_ONE_ADDRESS = 150
const MOST_WAITING = 200

const refuse = (error: string) => NextResponse.json({ error }, { status: 429 })

/**
 * Whether there's still room for one more, and counts it.
 *
 * The counters know how many came from an address and from a phone that day, and
 * not which ones. They all end at midnight: one that began with the first prayer
 * would give away when it was written. Someone who needs help gets twice the room.
 */
export async function noRoom(supabase: SupabaseClient, request: Request, phone: string, words: string): Promise<NextResponse | null> {
  const room = soundsSerious(words) ? 2 : 1
  const midnight = manilaDayStart(addDays(manilaDay(), 1)).getTime()
  const windowSeconds = Math.max(1, Math.ceil((midnight - Date.now()) / 1000))
  const counters = [
    { scope: "prayers-phone", id: phone, limit: FROM_ONE_PHONE },
    { scope: "prayers-address", id: getClientIp(request), limit: FROM_ONE_ADDRESS },
  ]
  for (const { scope, id, limit } of counters) {
    // "prayers" in the id as well, or its fingerprint would be the one that checking in leaves for the same address.
    const { ok } = await throttle(supabase, { scope, id: `prayers ${id}`, limit: room * limit, windowSeconds })
    if (!ok) return refuse("That's a lot of prayers for one day. Please send the rest tomorrow, or tell one of our leaders.")
  }
  const waiting = await Promise.all(
    ["prayers", "prayer_updates"].map((table) => supabase.from(table).select("id", { count: "exact", head: true }).eq("place", "waiting")),
  )
  const count = waiting.reduce((sum, one) => sum + (one.count ?? 0), 0)
  return count >= room * MOST_WAITING ? refuse("Our leaders have a lot to read right now. Please try again tomorrow, or tell one of them yourself.") : null
}
