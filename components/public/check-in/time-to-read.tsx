"use client"

import { useState } from "react"
import { useReady } from "@/components/public/check-in/use-ready"

const TOO_SOON_MS = 500

/**
 * Nobody can answer a question that appeared an instant ago. On weak signal
 * people tap again just as the reply lands, and that second tap is on "Yes, I'm
 * here" under a name they haven't read. So presses in the first half second
 * don't count. SteadyTaps can't catch these: the first tap was too long ago, or
 * on another page.
 */
export function TimeToRead({ children }: { children: React.ReactNode }) {
  const ready = useReady()
  // What came with the page itself was on screen long before this code ran.
  const [appeared] = useState(() => (ready ? performance.now() : 0))
  return (
    <div
      className="contents"
      onClickCapture={(event) => {
        if (performance.now() - appeared > TOO_SOON_MS) return
        event.preventDefault()
        event.stopPropagation()
      }}
    >
      {children}
    </div>
  )
}
