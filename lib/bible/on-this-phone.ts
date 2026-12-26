"use client"

import { useSyncExternalStore } from "react"

/**
 * What this phone keeps about someone's reading: where they were, how big they
 * like the letters, the days of a plan they've ticked. It's theirs. It stays
 * here, it's never sent anywhere, and no leader can see it.
 */
export type Kept = "ctj-bible" | "ctj-text-size" | "ctj-plans"

/** For phones that refuse to keep anything. It still works until the page is closed. */
const untilClosed = new Map<Kept, string>()
const listeners = new Set<() => void>()

export function kept(key: Kept): string | null {
  try {
    return window.localStorage.getItem(key) ?? untilClosed.get(key) ?? null
  } catch {
    return untilClosed.get(key) ?? null
  }
}

export function keep(key: Kept, value: string) {
  try {
    window.localStorage.setItem(key, value)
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
