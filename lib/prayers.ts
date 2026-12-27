import crypto from "node:crypto"
import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { addDays, daysBetween, manilaDay, manilaDayStart } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { problemWith, tidy } from "@/lib/prayer-words"
import type { Audience, LeaderPrayer, MyPrayer, Place, PrayerKey, PrayerKind, PrayersWaiting, Reason, WallPrayer } from "@/lib/prayer-types"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { soundsSerious } from "@/lib/sounds-serious"

/**
 * Praying together, without names. Server only.
 *
 * Nobody may be able to find out who wrote a prayer: not the leaders, and not us.
 * People were promised that, and some of them are children. So app/api/prayers
 * never looks at a cookie, nothing is stored or logged about when one came in, or
 * from where, and only the day is kept. Neither our host's log nor the database's
 * can tell writing from looking: both are one and the same request.
 */

/** A prayer goes away this long after its last word. */
const DAYS_KEPT = 30
export const lastDayFrom = (day: string) => addDays(day, DAYS_KEPT)

interface UpdateRow {
  id: string
  prayer_id: string
  nth: number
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

/** What someone sent, the way it's kept, and what's wrong with it if anything is. `toLeaders`: nobody else will see it. */
export function readWords(sent: unknown, { toLeaders = false } = {}): { words: string; problem: string | null } {
  const words = tidy(typeof sent === "string" ? sent : "")
  return { words, problem: problemWith(words, { toLeaders }) }
}

/** Whether whoever wrote it chose that only the leaders see it. Then what they add may say how to reach them, too. */
export async function isForLeaders(supabase: SupabaseClient, id: string): Promise<boolean> {
  const { data } = await supabase.from("prayers").select("audience").eq("id", id).maybeSingle<{ audience: Audience }>()
  return data?.audience === "leaders"
}

/** Only the code: the database's own words can hold what someone wrote. */
export function logProblem(what: string, error: unknown) {
  console.error(`prayers: couldn't ${what}:`, (error as { code?: string } | null)?.code ?? "no code")
}

export const NOT_YET = "Praying together isn't switched on yet, so nothing was sent."
/** The answer when something couldn't be saved. `error` is the database's. */
export function notSaved(what: string, error: { code?: string } | null): NextResponse {
  if (isMissing(error)) return NextResponse.json({ error: NOT_YET }, { status: 409 })
  logProblem(what, error)
  return NextResponse.json({ error: "That didn't work. Please try again." }, { status: 500 })
}

/** What a phone wants, for the database's one door. `last_day` is when it goes away again, and `most` is how many may wait to be read. */
type Wish =
  | { do: "read" }
  | { do: "write"; id: string; key_hash: string; kind: PrayerKind; words: string; audience: Audience; last_day: string; most: number }
  | { do: "update"; id: string; prayer: string; key_hash: string; words: string; answered: boolean; last_day: string; most: number }
  | { do: "take down"; id: string; key_hash: string }
  | { do: "prayed" | "not after all"; id: string }

/** 'another': that id has other words already. 'gone': no such prayer, or not with that key. 'full': too many wait to be read. */
type Said = "ok" | "another" | "gone" | "full"

/** The log has the size of a request too, so every one of them is this big. */
const SIZE = 4096

interface Prayers {
  enabled: boolean
  today: string
  prayers: PrayerRecord[]
}

/**
 * Everything a phone does here, and what's there now. It's always the same one
 * request, and it always brings all of them, so that no log can show who wrote
 * and who only looked. public.praying in the database says what else it takes.
 */
export async function praying(supabase: SupabaseClient, wish: Wish): Promise<Prayers & { said: Said }> {
  const today = manilaDay()
  const p = { ...wish, today, pad: "" }
  p.pad = "x".repeat(SIZE - (Buffer.byteLength(JSON.stringify({ p })) % SIZE))
  const { data, error } = await supabase.rpc("praying", { p })
  if (isMissing(error)) return { enabled: false, today, prayers: [], said: "ok" }
  if (error) throw error
  const { said, prayers, updates } = data as { said: Said; prayers: PrayerRow[]; updates: UpdateRow[] }
  // Newest day first. Within a day it's by their random ids: any other order could say who was first.
  const here = prayers.filter((row) => row.last_day >= today).sort((a, b) => b.written_on.localeCompare(a.written_on) || a.id.localeCompare(b.id))
  return {
    enabled: true,
    today,
    said,
    prayers: here.map((row) => ({ ...row, updates: updates.filter((one) => one.prayer_id === row.id).sort((a, b) => a.nth - b.nth) })),
  }
}

/** Every prayer that's still here. */
export const loadPrayers = (supabase: SupabaseClient): Promise<Prayers> => praying(supabase, { do: "read" })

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

/** So that one bored kid can't bury the leaders. */
const FROM_ONE_PHONE = 15
/** A whole hall shares one address, and on a prayer night each of them may write two or three. */
const FROM_ONE_ADDRESS = 400
/** Counted by themselves: nobody who needs help is turned away because of a hall full of others. */
const SERIOUS_FROM_ONE_ADDRESS = 100
const MOST_WAITING = 500

/** Someone who needs help is never turned away because of what others sent. */
export const mostWaiting = (words: string) => (soundsSerious(words) ? Number.MAX_SAFE_INTEGER : MOST_WAITING)

/**
 * Whether this phone, or this address, has sent too many today. It's only
 * counted in this server's memory and written down nowhere: next to the
 * check-ins, even a number could say who was writing.
 */
export function tooManyToday(request: Request, phone: string, words: string): boolean {
  const untilMidnight = manilaDayStart(addDays(manilaDay(), 1)).getTime() - Date.now()
  const address = getClientIp(request)
  const limits = soundsSerious(words)
    ? [{ from: `phone:${phone}`, limit: 2 * FROM_ONE_PHONE }, { from: `serious:${address}`, limit: SERIOUS_FROM_ONE_ADDRESS }]
    : [{ from: `phone:${phone}`, limit: FROM_ONE_PHONE }, { from: `address:${address}`, limit: FROM_ONE_ADDRESS }]
  return limits.some(({ from, limit }) => !rateLimit(`prayers-${from}`, limit, Math.max(1000, untilMidnight)).ok)
}
