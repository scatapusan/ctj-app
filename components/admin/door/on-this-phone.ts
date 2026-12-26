"use client"

import { useSyncExternalStore } from "react"

/**
 * Taps the server hasn't answered yet. They're kept on the phone, so closing
 * the page doesn't lose them.
 *
 * Ids and times only, never names: this stays here after the leader signs out.
 */
const KEY = "ctj-door-"

export interface Tap {
  here: boolean
  /** When they were tapped in. For an undo, the mark it takes back. */
  at: string
}

type Kept = Record<string, string | { undo: string }>

function read(eventId: string): Kept {
  try {
    return JSON.parse(window.localStorage.getItem(KEY + eventId) ?? "{}") as Kept
  } catch {
    return {}
  }
}

export function tapsFor(eventId: string): [string, Tap][] {
  return Object.entries(read(eventId)).map(([memberId, kept]) => [
    memberId,
    typeof kept === "string" ? { here: true, at: kept } : { here: false, at: kept.undo },
  ])
}

/** Remember what was last tapped for one person, or forget it. Only theirs: another tab may be keeping others. */
export function keepTap(eventId: string, memberId: string, tap: Tap | null) {
  const kept = read(eventId)
  if (tap) kept[memberId] = tap.here ? tap.at : { undo: tap.at }
  else delete kept[memberId]
  try {
    if (Object.keys(kept).length > 0) window.localStorage.setItem(KEY + eventId, JSON.stringify(kept))
    else window.localStorage.removeItem(KEY + eventId)
  } catch {
    // Storage is full or blocked. Taps still go out while the page is open.
  }
  listeners.forEach((listener) => listener())
}

export function eventsWithTaps(): string[] {
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(KEY))
      .map((key) => key.slice(KEY.length))
  } catch {
    return []
  }
}

export interface Waiting {
  marks: number
  undos: number
}

/** "2 check-ins are", "1 undo is", "4 check-ins and 1 undo are". Null when there's nothing. */
export function waitingWords({ marks, undos }: Waiting): string | null {
  const some = (count: number, what: string) => (count === 0 ? [] : [`${count} ${what}${count === 1 ? "" : "s"}`])
  const all = [...some(marks, "check-in"), ...some(undos, "undo")]
  return all.length > 0 ? `${all.join(" and ")} ${marks + undos === 1 ? "is" : "are"}` : null
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/**
 * What's on this phone for every event, or every one but the event whose door
 * is on screen. That door knows better which of its taps are only just on their way.
 */
export function useLeftOnPhone(openDoor?: string): Waiting {
  const taps = () => eventsWithTaps().filter((eventId) => eventId !== openDoor).flatMap(tapsFor)
  const count = (here: boolean) => () => taps().filter(([, tap]) => tap.here === here).length
  return {
    marks: useSyncExternalStore(subscribe, count(true), () => 0),
    undos: useSyncExternalStore(subscribe, count(false), () => 0),
  }
}
