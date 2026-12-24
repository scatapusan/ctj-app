"use client"

import { useCallback, useEffect, useRef, useState } from "react"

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
    let saved: Partial<T> = {}
    try {
      saved = JSON.parse(window.sessionStorage.getItem(key) ?? "{}") as Partial<T>
    } catch {
      // Private mode, or storage is full. The form still works.
    }
    setValue({ ...empty.current, ...saved })
  }, [key])

  const change = useCallback(
    (patch: Partial<T>) => {
      setValue((now) => {
        const next = { ...now, ...patch }
        try {
          window.sessionStorage.setItem(key, JSON.stringify(next))
        } catch {
          // As above.
        }
        return next
      })
    },
    [key],
  )

  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(key)
    } catch {
      // As above.
    }
  }, [key])

  return { value, change, clear }
}
