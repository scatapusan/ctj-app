"use client"

import { useMemo } from "react"
import { api, ApiFailure, type ApiOptions } from "@/lib/api-client"
import { isAnswered, isGlad } from "@/components/public/pray/glad"
import { keep, kept, useKept, type Kept } from "@/lib/bible/on-this-phone"
import { newId } from "@/lib/new-id"
import type { MyPrayer, PrayerKey, WallPrayer } from "@/lib/prayer-types"

/**
 * What this phone keeps about prayers: the keys to the ones written here, though
 * not their words, and which ones somebody here has prayed for. The server knows
 * neither, because it isn't told whose phone this is.
 */

/** Asks our server without cookies, so it isn't told who this phone remembers. */
export const withoutName = <T = Record<string, unknown>>(url: string, options: ApiOptions = {}) => api<T>(url, { ...options, credentials: "omit" })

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

/** Everything about it that can be news. */
export const standing = ({ place, reason, prayed, updates }: Pick<MyPrayer, "place" | "reason" | "prayed" | "updates">) =>
  [place, reason, prayed, ...updates.map((one) => one.place)].join()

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
      await withoutName("/api/prayers/prayed", { method: "POST", body: next }).catch((failure) => {
        if (failure instanceof ApiFailure && failure.offline) throw failure
      })
      keep("ctj-prayed-to-tell", JSON.stringify(toTell().slice(1)))
    }
  } catch {
    // Next time.
  } finally {
    telling = false
  }
}
