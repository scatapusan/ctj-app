"use client"

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react"
import type { PrayerKind } from "@/lib/prayer-types"

/**
 * That someone is writing is in the address, after a #: /pray#ask. So the
 * phone's Back closes the form, and a page that was lost opens at it again. A
 * browser never sends that part to anyone. After a ? our host would have it, with
 * the time and whose phone it is, each time they load the page while writing.
 */
const CHANGED = "writing"

function subscribe(changed: () => void) {
  const events = ["hashchange", "popstate", CHANGED]
  events.forEach((event) => window.addEventListener(event, changed))
  return () => events.forEach((event) => window.removeEventListener(event, changed))
}

export function kindInAddress(): PrayerKind | null {
  const kind = window.location.hash.slice(1)
  return kind === "ask" || kind === "thanks" ? kind : null
}

export const writeHref = (kind: PrayerKind) => `/pray#${kind}`

export function startWriting(kind: PrayerKind) {
  // A quick double tap is one opening, not two steps for Back to undo.
  if (kindInAddress()) return
  window.history.pushState({ opened: "write" }, "", writeHref(kind))
  window.dispatchEvent(new Event(CHANGED))
}

export function useWriting() {
  const kind = useSyncExternalStore(subscribe, kindInAddress, () => null)
  const closing = useRef(false)
  useEffect(() => {
    closing.current = false
  }, [kind])

  const close = useCallback(() => {
    if (closing.current) return
    // Going back takes a moment. A second tap in that time would leave the page.
    if (window.history.state?.opened === "write") {
      closing.current = true
      return window.history.back()
    }
    window.history.replaceState(null, "", "/pray")
    window.dispatchEvent(new Event(CHANGED))
  }, [])
  return { kind, close }
}
