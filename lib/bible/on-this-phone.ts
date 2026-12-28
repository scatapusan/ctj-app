"use client"

import { useSyncExternalStore } from "react"

/**
 * What this phone keeps about someone's reading: where they were, in which Bible,
 * whether lessons are in Tagalog, how big they like the letters, the days of a plan they've ticked. It's theirs. It stays
 * here, it's never sent anywhere, and no leader can see it.
 *
 * And for the Pray page, which has more to say about it: components/public/pray/on-this-phone.ts.
 */
export type Kept = "ctj-bible" | "ctj-bible-in" | "ctj-lessons-in" | "ctj-text-size" | "ctj-plans" | "ctj-prayers" | "ctj-prayed" | "ctj-prayed-to-tell" | "ctj-prayers-today"

/** For phones that refuse to keep anything. It still works until the page is closed. */
const untilClosed = new Map<Kept, string>()
const listeners = new Set<() => void>()

export function kept(key: Kept): string | null {
  // On a full phone, what's still in its storage is older than this.
  const held = untilClosed.get(key)
  if (held !== undefined) return held
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function keep(key: Kept, value: string) {
  try {
    window.localStorage.setItem(key, value)
    untilClosed.delete(key)
  } catch {
    untilClosed.set(key, value)
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener("storage", listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener("storage", listener)
  }
}

/** Null until the page is awake, as well as when there's nothing. */
export const useKept = (key: Kept) =>
  useSyncExternalStore(
    subscribe,
    () => kept(key),
    () => null,
  )
