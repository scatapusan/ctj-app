"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export function dropDraft(key: string): void {
  try {
    window.sessionStorage.removeItem(key)
  } catch {
    // As below.
  }
}

/** Puts one back, for whoever left by accident. */
export function keepDraft(key: string, value: object): void {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Private mode, or storage is full. The form still works.
  }
}

/** What was kept there, or null. */
export function recallDraft<T extends object>(key: string): T | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(key) ?? "null") as T | null
  } catch {
    return null
  }
}

/**
 * What someone has typed so far, kept in this tab until they send it.
 *
 * Phones throw away background tabs: people went to look for their mother's
 * number and came back to an empty form. It lives in sessionStorage, so it goes
 * when the tab is closed, and `key` should name the person or the try, so one
 * person's answers never show up for the next one on a shared phone.
 */
export function useDraft<T extends object>(key: string, blank: T) {
  const [value, setValue] = useState<T>(blank)
  const empty = useRef(blank)

  // After mounting, because the server has nothing saved and the two must match.
  // A new key starts from empty: it is somebody else.
  useEffect(() => {
    setValue({ ...empty.current, ...recallDraft<Partial<T>>(key) })
  }, [key])

  const change = useCallback(
    (patch: Partial<T>) => {
      setValue((now) => {
        const next = { ...now, ...patch }
        keepDraft(key, next)
        return next
      })
    },
    [key],
  )

  const clear = useCallback(() => dropDraft(key), [key])

  return { value, change, clear }
}
