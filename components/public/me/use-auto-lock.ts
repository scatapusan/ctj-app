"use client"

import { useEffect, useRef } from "react"
import { whenOtherTabsSay } from "@/lib/other-tabs"
import { timeSince } from "@/lib/time-since"

const HIDDEN_MS = 5 * 60_000
const IDLE_MS = 15 * 60_000

/**
 * Lock the page when nobody seems to be there: five minutes in the background,
 * or fifteen without a touch. Phones get lent, and left on tables.
 *
 * And at once when the big screen comes up in this browser: a leader may have
 * their own page open in the next tab.
 *
 * It compares clock times instead of trusting one long timer, because phones
 * pause timers in the background.
 */
export function useAutoLock(active: boolean, onLock: () => void) {
  const lock = useRef(onLock)
  useEffect(() => {
    lock.current = onLock
  })

  useEffect(() => {
    if (!active) return
    let touchedAt = Date.now()
    let hiddenAt: number | null = document.hidden ? touchedAt : null

    function check() {
      if (timeSince(touchedAt) > IDLE_MS || (hiddenAt !== null && timeSince(hiddenAt) > HIDDEN_MS)) lock.current()
    }
    function touched() {
      check()
      touchedAt = Date.now()
    }
    function visibilityChanged() {
      check()
      hiddenAt = document.hidden ? Date.now() : null
    }

    const timer = setInterval(check, 15_000)
    const touches = ["pointerdown", "keydown", "scroll"] as const
    for (const name of touches) window.addEventListener(name, touched, { capture: true, passive: true })
    document.addEventListener("visibilitychange", visibilityChanged)
    const stop = whenOtherTabsSay("closed", () => lock.current())
    return () => {
      stop()
      clearInterval(timer)
      for (const name of touches) window.removeEventListener(name, touched, { capture: true })
      document.removeEventListener("visibilitychange", visibilityChanged)
    }
  }, [active])
}
