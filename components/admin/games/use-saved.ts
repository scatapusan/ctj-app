"use client"

import { useCallback, useState } from "react"

/**
 * Kept on this phone until the tab is closed, so a refresh in the middle of a
 * game doesn't lose the groups. Ids only, never names.
 */
export function useSaved<T extends object>(key: string, start: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = sessionStorage.getItem(key)
      return saved ? { ...start, ...(JSON.parse(saved) as Partial<T>) } : start
    } catch {
      return start
    }
  })
  const save = useCallback(
    (next: T) => {
      setValue(next)
      try {
        sessionStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Private browsing can refuse. It still works, it just won't survive a refresh.
      }
    },
    [key],
  )
  return [value, save]
}
