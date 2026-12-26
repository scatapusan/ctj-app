"use client"

import { useEffect, useRef } from "react"
import { useSearchParams } from "next/navigation"
import { useWakeLock } from "@/lib/use-wake-lock"

/**
 * One thing at a time, filling the screen, for whoever holds the phone while
 * others listen: a lesson to lead, or prayers to pray through.
 *
 * The step is in the address, so the phone's Back goes one step back, and a phone
 * that dropped the page while they were in Messenger opens it again where they
 * were. The arrow keys work too, for a laptop on a table or a TV.
 */
export function useOneAtATime({
  name,
  first,
  last,
  paused,
  onMove,
  onLeave,
}: {
  /** What the address calls the step: ?at=3 */
  name: string
  first: number
  last: number
  /** Something is open on top, and the arrow keys are for that. */
  paused?: boolean
  /** Another step is showing. */
  onMove?: () => void
  /** Closed, with no page of ours behind it to go back to: it was opened by its own link. */
  onLeave: () => void
}) {
  const at = Math.min(Math.max(Math.trunc(Number(useSearchParams().get(name))) || first, first), last)
  /** Takes the cursor at every step, so a screen reader reads on from there. */
  const heading = useRef<HTMLHeadingElement>(null)
  useWakeLock()

  // The second half of a double tap mustn't skip one. Any slower, and they're looking ahead.
  const movedAt = useRef(-Infinity)
  function tooSoon() {
    const now = performance.now()
    if (now - movedAt.current < 400) return true
    movedAt.current = now
    return false
  }

  // Our own steps behind this one, kept with it by the browser, through a reload too.
  const behind = () => (window.history.state as { steps?: number } | null)?.steps ?? 0
  /** Whether it moved. */
  function next(): boolean {
    if (at === last || tooSoon()) return false
    window.history.pushState({ steps: behind() + 1 }, "", `?${name}=${at + 1}`)
    return true
  }
  function back() {
    if (at === first || tooSoon()) return
    if (behind() > 0) window.history.back()
    else window.history.replaceState(null, "", `?${name}=${at - 1}`)
  }

  // Back past all of them, to the page this was opened from. If it was opened by
  // itself there's nothing there, and we're still here a moment later.
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(leaving.current), [])
  function close() {
    if (tooSoon()) return
    window.history.go(-behind() - 1)
    leaving.current = setTimeout(onLeave, 500)
  }

  const shown = useRef(at)
  useEffect(() => {
    if (shown.current === at) return
    shown.current = at
    onMove?.()
    heading.current?.focus({ preventScroll: true })
    window.scrollTo({ top: 0 })
  }, [at, onMove])

  useEffect(() => {
    if (paused) return
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === "ArrowRight") next()
      if (event.key === "ArrowLeft") back()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return { at, heading, next, back, close }
}
