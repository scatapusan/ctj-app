import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { MyPrayersResponse, PrayerKey, WallResponse } from "@/lib/prayer-types"
import { fingerprint, isForLeaders, lastDayFrom, loadPrayers, logProblem, mostWaiting, notSaved, NOT_YET, openedBy, praying, readWords, tooManyToday, wallOf } from "@/lib/prayers"
import { manilaDay } from "@/lib/manila"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { filledUpAtRandom } from "@/lib/same-size"
import { soundsSerious } from "@/lib/sounds-serious"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

export const dynamic = "force-dynamic"

type Body = Record<string, unknown>
type Answer = (supabase: SupabaseClient, body: Body, request: Request) => Promise<NextResponse>

const OK = () => NextResponse.json({ ok: true })
const refuse = (error: string, status: number, code?: string) => NextResponse.json({ error, ...(code && { code }) }, { status })
const START_AGAIN = "That didn't work. Please go back and write it again."
const NOT_NOW = "That's a lot of prayers for one day. Please send the rest tomorrow, or tell one of our leaders."
/** Never "tomorrow" to somebody who needs help today. The form says what they can do instead. */
const DIDNT_GET_THROUGH = "This didn't get through to our leaders."
const FULL = "Our leaders have a lot to read right now. Please try again tomorrow, or tell one of them yourself."
const GONE = "That prayer isn't here anymore. You can write a new one."

/** More than one phone can have written in 30 days. */
const MOST_KEYS = 500
const isKey = (one: unknown): one is PrayerKey => {
  const { id, key } = (one ?? {}) as Partial<PrayerKey>
  return isUuid(id) && isUuid(key)
}

/** What's on the wall. */
const wall: Answer = async (supabase) => {
  try {
    const { enabled, today, prayers } = await loadPrayers(supabase)
    return NextResponse.json({ enabled, today, prayers: wallOf(prayers, today) } satisfies WallResponse)
  } catch (error) {
    logProblem("load the wall", error)
    return refuse("We couldn't load the prayers. Please try again.", 500)
  }
}

/**
 * What a phone wrote, by the keys it keeps: { keys: [{ id, key }] }. Where each
 * one is, and how many prayed. What isn't in the answer isn't there anymore.
 */
const mine: Answer = async (supabase, { keys }) => {
  try {
    const { enabled, today, prayers } = await loadPrayers(supabase)
    // Not an empty list: the phone would think they're all gone.
    if (!enabled) throw null
    const theirs = openedBy(Array.isArray(keys) ? keys.slice(0, MOST_KEYS).filter(isKey) : [], prayers)
    return NextResponse.json({ today, prayers: theirs } satisfies MyPrayersResponse)
  } catch (error) {
    logProblem("open a phone's own", error)
    return refuse("We couldn't look just now. Please try again.", 500)
  }
}

/** What a phone did, and how that went. */
async function save(supabase: SupabaseClient, what: string, wish: Parameters<typeof praying>[1]): Promise<NextResponse> {
  try {
    const { enabled, said } = await praying(supabase, wish)
    if (!enabled) return refuse(NOT_YET, 409)
    if (said === "full") return refuse(FULL, 429)
    if (said === "gone") return refuse(GONE, 404)
    // An earlier try got through, with other words. Those stay, and the phone sends these as a new one.
    if (said === "another") return refuse("Something else was sent already. Please send this again.", 409, "ANOTHER")
    return OK()
  } catch (error) {
    return notSaved(what, error as { code?: string })
  }
}

/**
 * Something to pray for, or to thank God for: { id, key, phone, kind, words,
 * audience }. The form makes the id and the key when it opens, so a second try
 * after a lost reply is the same prayer. `phone` is a random number for counting,
 * a new one every day.
 */
const write: Answer = async (supabase, body, request) => {
  const { id, key, phone, kind, audience } = body
  if (!isUuid(id) || !isUuid(key) || !isUuid(phone) || !(kind === "ask" || kind === "thanks") || !(audience === "everyone" || audience === "leaders")) {
    return refuse(START_AGAIN, 400)
  }
  const { words, problem } = readWords(body.words, { toLeaders: audience === "leaders" })
  if (problem) return refuse(problem, 400)
  if (tooManyToday(request, phone, words)) return refuse(soundsSerious(words) ? DIDNT_GET_THROUGH : NOT_NOW, 429)
  const theirs = { words, last_day: lastDayFrom(manilaDay()), most: mostWaiting(words) }
  return save(supabase, "save a prayer", { do: "write", id, key_hash: fingerprint(key), kind, audience, ...theirs })
}

/**
 * An update from the phone that wrote the prayer: { id, prayerId, key, phone,
 * words, answered, toLeaders }. A leader reads it first, like the prayer. It
 * keeps the prayer here for another 30 days.
 */
const update: Answer = async (supabase, body, request) => {
  const { id, prayerId, key, phone } = body
  if (!isUuid(id) || !isUuid(prayerId) || !isUuid(key) || !isUuid(phone)) return refuse(START_AGAIN, 400)
  const { words, problem } = readWords(body.words, { toLeaders: body.toLeaders === true && (await isForLeaders(supabase, prayerId)) })
  if (problem) return refuse(problem, 400)
  if (tooManyToday(request, phone, words)) return refuse(soundsSerious(words) ? DIDNT_GET_THROUGH : NOT_NOW, 429)
  const theirs = { words, last_day: lastDayFrom(manilaDay()), most: mostWaiting(words) }
  return save(supabase, "save an update", { do: "update", id, prayer: prayerId, key_hash: fingerprint(key), answered: body.answered === true, ...theirs })
}

/** For good, with its updates: { id, key }. The answer is the same when it's gone already, or the key is wrong. */
const takeDown: Answer = async (supabase, { id, key }) =>
  isUuid(id) && isUuid(key) ? save(supabase, "take a prayer down", { do: "take down", id, key_hash: fingerprint(key) }) : OK()

/**
 * "I prayed", for one that's on the wall, or not after all: { id }. Only the
 * number is kept, and only whoever wrote it sees it. The phone remembers that it did.
 */
const prayed =
  (wish: "prayed" | "not after all"): Answer =>
  async (supabase, { id }, request) => {
    // A hall can go through all of them together, from one address.
    if (!rateLimit(`prayed:${getClientIp(request)}`, 600, 60_000).ok) return refuse("That's a lot at once. Please wait a minute.", 429)
    return isUuid(id) ? save(supabase, "count who prayed", { do: wish, id }) : OK()
  }

const DO = new Map<unknown, Answer>([
  ["wall", wall],
  ["mine", mine],
  ["write", write],
  ["update", update],
  ["take down", takeDown],
  ["prayed", prayed("prayed")],
  ["not after all", prayed("not after all")],
])

/**
 * Everything about prayers that anyone may do: { do: "wall", ... }. One address
 * for reading and for writing, because our host keeps a log of who asked for
 * which address, and when. The answers are all filled up, so their size says
 * nothing either. Nobody can find out who wrote: see lib/prayers.ts.
 */
export async function POST(request: Request) {
  const body = ((await request.json().catch(() => null)) ?? {}) as Body
  const answer = (await DO.get(body.do)?.(createRouteHandlerClient(), body, request)) ?? refuse("That didn't work. Please open the page again.", 400)
  return NextResponse.json(filledUpAtRandom((await answer.json()) as object), { status: answer.status })
}
