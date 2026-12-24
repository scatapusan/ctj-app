"use client"

import { useEffect, useRef } from "react"

const HIDDEN_MS = 5 * 60_000
const IDLE_MS = 15 * 60_000

/**
 * Lock the page when nobody seems to be there: five minutes in the background,
 * or fifteen without a touch. Phones get lent, and left on tables.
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
      const now = Date.now()
      if (now - touchedAt > IDLE_MS || (hiddenAt !== null && now - hiddenAt > HIDDEN_MS)) lock.current()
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
    return () => {
      clearInterval(timer)
      for (const name of touches) window.removeEventListener(name, touched, { capture: true })
      document.removeEventListener("visibilitychange", visibilityChanged)
    }
  }, [active])
}
