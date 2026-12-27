"use client"

import { useMemo } from "react"
import { api, ApiFailure } from "@/lib/api-client"
import { isAnswered, isGlad } from "@/components/public/pray/glad"
import { keep, kept, useKept, type Kept } from "@/lib/bible/on-this-phone"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { filledUp } from "@/lib/same-size"
import type { Audience, MyPrayer, PrayerKey, PrayerKind, WallPrayer } from "@/lib/prayer-types"

/**
 * What this phone keeps about prayers: the keys to the ones written here, though
 * not their words, and which ones somebody here has prayed for. The server knows
 * neither, because it isn't told whose phone this is.
 */

type Wish = "wall" | "mine" | "write" | "update" | "take down" | "prayed" | "not after all"

/**
 * Asks our server without cookies, so it isn't told who this phone remembers.
 * Always the same address, as big as any other, and it doesn't say which page it
 * comes from: see app/api/prayers/route.ts.
 */
export function withoutName<T = Record<string, unknown>>(wish: Wish, body: Record<string, unknown> = {}): Promise<T> {
  // What they write goes in place of one that means nothing.
  if (wish === "write" || wish === "update") clearTimeout(meaningNothing.pop())
  return api<T>("/api/prayers", { method: "POST", body: filledUp({ do: wish, ...body }), credentials: "omit", referrerPolicy: "no-referrer" })
}

let meaningNothing: ReturnType<typeof setTimeout>[] = []

/**
 * Whoever writes something sends a request for it, by itself. Our host can note
 * when a phone sends one, so everyone who opens Pray sends one or two like that,
 * some time in the next minutes. What comes back isn't looked at. Gives back how
 * to stop, for when they leave.
 */
export function sendAsMuchAsAnyone(): () => void {
  meaningNothing = Array.from({ length: Math.random() < 0.5 ? 1 : 2 }, () =>
    setTimeout(() => void withoutName("mine", { keys: [] }).catch(() => {}), 15_000 + Math.random() * 150_000),
  )
  return () => {
    meaningNothing.forEach(clearTimeout)
    meaningNothing = []
  }
}

/**
 * Send words under an id, and once more under a new one when that id turns out to
 * be taken: an earlier try got through after all, with other words. Those stay,
 * because a leader may be reading them this minute.
 */
export async function sendOnce(ids: PrayerKey, send: (ids: PrayerKey) => Promise<unknown>, onNew: (ids: PrayerKey) => void): Promise<void> {
  try {
    await send(ids)
  } catch (failure) {
    if (!(failure instanceof ApiFailure && failure.code === "ANOTHER")) throw failure
    const another = { id: newId(), key: newId() }
    onNew(another)
    await send(another)
  }
}

function read<T>(text: string | null, empty: T): T {
  try {
    return (JSON.parse(text ?? "null") as T | null) ?? empty
  } catch {
    return empty
  }
}
const now = <T>(key: Kept, empty: T) => read(kept(key), empty)

// ---- Written here -------------------------------------------------------------------

export interface Written extends PrayerKey {
  day: string
  /** We heard back that it arrived. If not, it may have. */
  arrived: boolean
  /** How it stood when they last looked. */
  seen: string
}

/** Everything about it that can be news. An update that nobody has read yet is their own doing. */
export const standing = ({ place, reason, prayed, updates }: Pick<MyPrayer, "place" | "reason" | "prayed" | "updates">) =>
  [place, reason, prayed, ...updates.flatMap((one) => (one.place === "waiting" ? [] : one.place))].join()

const NOTHING_YET = standing({ place: "waiting", reason: null, prayed: 0, updates: [] })
export const justWritten = ({ id, key }: PrayerKey, day: string): Written => ({ id, key, day, arrived: false, seen: NOTHING_YET })

export function useWritten(): Written[] {
  const text = useKept("ctj-prayers")
  return useMemo(() => read<Written[]>(text, []), [text])
}

export function remember(one: Written) {
  const all = now<Written[]>("ctj-prayers", [])
  const known = all.some(({ id }) => id === one.id)
  keep("ctj-prayers", JSON.stringify(known ? all.map((other) => (other.id === one.id ? one : other)) : [...all, one]))
}

export function forget(...ids: string[]) {
  keep("ctj-prayers", JSON.stringify(now<Written[]>("ctj-prayers", []).filter(({ id }) => !ids.includes(id))))
}

/** Send a prayer under the ids of its form, and keep them here only if they want that. `onNew` hears it when it had to be under others. */
export function sendPrayer(
  ids: PrayerKey,
  { remembered, ...prayer }: { kind: PrayerKind; words: string; audience: Audience; remembered: boolean },
  onNew: (ids: PrayerKey) => void,
): Promise<void> {
  return sendOnce(
    ids,
    async ({ id, key }) => {
      const written = justWritten({ id, key }, manilaDay())
      // Before we know that it arrived: if the answer gets lost, they can still take it down.
      if (remembered) remember(written)
      else forget(id)
      try {
        await withoutName("write", { id, key, phone: numberFor(written.day), ...prayer })
      } catch (failure) {
        if (failure instanceof ApiFailure && failure.status >= 400 && failure.status < 500 && failure.code !== "ANOTHER") forget(id)
        throw failure
      }
      if (remembered) remember({ ...written, arrived: true })
    },
    onNew,
  )
}

/** For the counter that stops one phone from burying the leaders. A new number every day, so it can't tie anything together. */
export function numberFor(day: string): string {
  const last = now("ctj-prayers-today", { day: "", number: "" })
  if (last.day === day) return last.number
  const number = newId()
  keep("ctj-prayers-today", JSON.stringify({ day, number }))
  return number
}

// ---- Prayed for ---------------------------------------------------------------------

type OnTheWall = Pick<WallPrayer, "id" | "kind" | "updates">

/** Once God has answered there's something new to do, so thanking Him is kept apart from having prayed for it. */
const thanked = (id: string) => `${id} thanks`
const markFor = (prayer: OnTheWall) => (isGlad(prayer) ? thanked(prayer.id) : prayer.id)

export interface Prayed {
  /** They've done what there is to do for this one now. */
  has: (prayer: OnTheWall) => boolean
  /** God answered what somebody on this phone prayed for. */
  andAnswered: (prayer: OnTheWall) => boolean
}

export function usePrayed(): Prayed {
  const text = useKept("ctj-prayed")
  return useMemo(() => {
    const marks = new Set(read<string[]>(text, []))
    return { has: (prayer) => marks.has(markFor(prayer)), andAnswered: (prayer) => isAnswered(prayer) && marks.has(prayer.id) }
  }, [text])
}

interface Tap {
  id: string
  takeBack: boolean
}
const toTell = () => now<Tap[]>("ctj-prayed-to-tell", [])

/** They're gone from the wall after a month or so, and then nobody asks for them again. */
const AS_MANY_AS = 500

/** "I prayed", or not after all. */
export function setPrayed(prayer: OnTheWall, prayed: boolean) {
  const { id } = prayer
  const before = now<string[]>("ctj-prayed", [])
  const others = before.filter((mark) => mark !== markFor(prayer))
  const after = prayed ? [...others, markFor(prayer)].slice(-AS_MANY_AS) : others
  keep("ctj-prayed", JSON.stringify(after))

  // Whoever prayed for it and thanks God now is still one person.
  const counts = (marks: string[]) => marks.includes(id) || marks.includes(thanked(id))
  if (counts(before) === counts(after)) return
  // "1 person prayed for this" would be themselves.
  if (now<Written[]>("ctj-prayers", []).some((one) => one.id === id)) return
  keep("ctj-prayed-to-tell", JSON.stringify([...toTell(), { id, takeBack: !prayed }]))
  void tell()
}

let telling = false
/** Lets the server count the taps. Without signal they wait here, and whoever tapped doesn't have to. */
export async function tell() {
  if (telling) return
  telling = true
  try {
    for (let [next] = toTell(); next; [next] = toTell()) {
      await withoutName(next.takeBack ? "not after all" : "prayed", { id: next.id }).catch((failure) => {
        if (failure instanceof ApiFailure && (failure.offline || failure.status === 429)) throw failure
      })
      keep("ctj-prayed-to-tell", JSON.stringify(toTell().slice(1)))
    }
  } catch {
    // Next time.
  } finally {
    telling = false
  }
}
