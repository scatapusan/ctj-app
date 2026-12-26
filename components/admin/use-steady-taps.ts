"use client"

import { useCallback, useRef } from "react"

const WINDOW_MS = 800
const REACH_PX = 32
const PRESSABLE = "a, button, summary, label, input, select, textarea"

interface LastTap {
  at: number
  x: number
  y: number
  on: Element | null
  /** It's the same button, but pressing it again would do something else now. */
  changed: boolean
}

/**
 * People tap twice to be sure. The second tap must not land on something the
 * first one brought up: a double tap on More used to come down on Sign out. So a
 * tap in the same place right after is ignored if it isn't on the same button.
 *
 * Pressing the same button again counts, because that's how you count to five.
 * So does a quick tap anywhere else: friends arrive together.
 */
export function useSteadyTaps() {
  const last = useRef<LastTap>({ at: -Infinity, x: 0, y: 0, on: null, changed: false })

  const onClickCapture = useCallback((event: React.MouseEvent) => {
    const { at, x, y, on, changed } = last.current
    const target = event.target as Element
    const onto = target.closest(PRESSABLE)
    const since = event.timeStamp - at
    // Enter has no place on the screen, so there only the button says whether it's the same press.
    const near = event.detail === 0 ? onto === on : Math.hypot(event.clientX - x, event.clientY - y) < REACH_PX
    const again =
      // A tap on a label clicks its box as well, in the same instant.
      since > 30 &&
      since < WINDOW_MS &&
      on !== null &&
      ((near && (onto !== on || changed)) ||
        // The bar with Undo slides in over the last name on the screen, just as that one gets tapped.
        (changed && event.detail > 0 && target.closest("[data-bars]") !== null))
    if (again) {
      event.preventDefault()
      event.stopPropagation()
    } else last.current = { at: event.timeStamp, x: event.clientX, y: event.clientY, on: onto, changed: false }
  }, [])

  /** What was just tapped means something else from now on. */
  const changed = useCallback(() => {
    last.current.changed = true
  }, [])

  return { onClickCapture, changed }
}
