"use client"

import { useCallback, useRef } from "react"

const WINDOW_MS = 700
const REACH_PX = 32

/**
 * People tap twice to be sure. When the first tap changes what's on screen, the
 * second one lands on whatever has just appeared there: "Yes, I'm here", under
 * a name nobody has read yet. So a second tap on the same spot, right after,
 * counts as the same tap.
 *
 * Put it around a flow. Sheets opened from inside are covered too.
 */
export function SteadyTaps({ children }: { children: React.ReactNode }) {
  const last = useRef({ at: -Infinity, x: 0, y: 0 })

  const onClickCapture = useCallback((event: React.MouseEvent) => {
    // The keyboard has no spot on the screen, and Enter is rarely pressed twice.
    // Nor has the click that our checkboxes send to the form around them.
    if (!event.detail) return
    const { at, x, y } = last.current
    const since = event.timeStamp - at
    last.current = { at: event.timeStamp, x: event.clientX, y: event.clientY }
    // A tap on a label clicks its checkbox as well, in the same instant.
    if (since < 30 || since > WINDOW_MS) return
    if (Math.hypot(event.clientX - x, event.clientY - y) > REACH_PX) return
    event.preventDefault()
    event.stopPropagation()
  }, [])

  return (
    <div onClickCapture={onClickCapture} className="contents">
      {children}
    </div>
  )
}
