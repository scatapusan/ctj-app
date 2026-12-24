"use client"

import { useCallback, useEffect, useRef } from "react"
import { useSearchParams } from "next/navigation"

function addressWith(name: string, value: string | null): string {
  const params = new URLSearchParams(window.location.search)
  if (value === null) params.delete(name)
  else params.set(name, value)
  return `${window.location.pathname}?${params}`
}

/** Change one thing in the address without adding a step for Back, or asking the server. */
export function replaceInAddress(name: string, value: string | null) {
  window.history.replaceState(null, "", addressWith(name, value))
}

/**
 * Something that opens over a page and is named in the address (?record=).
 * Opening it adds a step, so the phone's Back button closes it instead of
 * leaving the page, and a refresh or a shared link opens the same thing.
 */
export function useOpened(name: string) {
  const value = useSearchParams().get(name)
  const closing = useRef(false)

  useEffect(() => {
    closing.current = false
  }, [value])

  const open = useCallback(
    (next: string) => {
      // A quick double tap is one opening, not two steps for Back to undo.
      if (new URLSearchParams(window.location.search).has(name)) return
      window.history.pushState({ opened: name }, "", addressWith(name, next))
    },
    [name],
  )

  /** Move to the next one without making Back walk through all of them. */
  const swap = useCallback(
    (next: string) => {
      const ours = window.history.state?.opened === name
      window.history.replaceState(ours ? { opened: name } : null, "", addressWith(name, next))
    },
    [name],
  )

  const close = useCallback(() => {
    if (closing.current) return
    // Going back takes a moment. A second tap in that time would leave the page.
    if (window.history.state?.opened === name) {
      closing.current = true
      window.history.back()
    } else replaceInAddress(name, null)
  }, [name])

  return { value, open, swap, close }
}
