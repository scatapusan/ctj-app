"use client"

import { useEffect } from "react"
import { timeSince } from "@/lib/time-since"

/**
 * When somebody last did something in the console, in any tab of this browser.
 * The big screen beside it goes by that: once nobody has for a while, it closes
 * the rest again (components/admin/live/beside-the-screen.ts).
 */
const KEY = "ctj-console-used"

export function sinceLastTouch(): number {
  try {
    return timeSince(Number(window.localStorage.getItem(KEY) ?? 0))
  } catch {
    return Infinity
  }
}

/** For every page of the console, and for a form that a leader has opened from there. */
export function useNotesTouches(active = true) {
  useEffect(() => {
    if (!active) return
    let noted = 0
    const touched = () => {
      // The big screen itself doesn't count. Anyone can walk up to that one.
      if (Date.now() - noted < 10_000 || window.location.pathname === "/admin/live") return
      noted = Date.now()
      try {
        window.localStorage.setItem(KEY, String(noted))
      } catch {
        // A browser that keeps nothing. Then the rest closes sooner.
      }
    }
    window.addEventListener("pointerdown", touched)
    window.addEventListener("keydown", touched)
    return () => {
      window.removeEventListener("pointerdown", touched)
      window.removeEventListener("keydown", touched)
    }
  }, [active])
}
