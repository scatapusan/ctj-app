"use client"

import { useCallback, useRef } from "react"

const WINDOW_MS = 800
const REACH_PX = 32

/**
 * People tap twice to be sure. The second tap must not land on something the
 * first one changed: the undo bar that just appeared, or the same row, which
 * now opens a sheet. So a tap in the same place right after a mark is ignored.
 * A quick tap anywhere else counts, because friends arrive in fives.
 */
export function useSteadyTaps() {
  const last = useRef({ at: -Infinity, x: 0, y: 0 })

  const onClickCapture = useCallback((event: React.MouseEvent) => {
    const { at, x, y } = last.current
    const near = Math.hypot(event.clientX - x, event.clientY - y) < REACH_PX
    if (near && event.timeStamp - at < WINDOW_MS) {
      event.preventDefault()
      event.stopPropagation()
    }
  }, [])

  const marked = useCallback((event: React.MouseEvent) => {
    last.current = { at: event.timeStamp, x: event.clientX, y: event.clientY }
  }, [])

  return { onClickCapture, marked }
}
