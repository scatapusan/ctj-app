"use client"

import { useEffect, useRef } from "react"

/**
 * Some taps take away the very button they were made on: someone chosen goes off
 * the list. Say where the cursor should go then, so a keyboard or a screen reader
 * isn't left at the top of the page. It moves once `data` has changed.
 */
export function useFocusAfter(data: unknown) {
  const next = useRef<string | null>(null)
  useEffect(() => {
    if (next.current && document.activeElement === document.body) document.getElementById(next.current)?.focus({ preventScroll: true })
    next.current = null
  }, [data])
  return (id: string) => {
    next.current = id
  }
}
