"use client"

import { useEffect, useRef } from "react"

/** What came of a button that has gone. It takes the button's place, and the cursor with it. */
export function Answer({ children }: { children: React.ReactNode }) {
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => line.current?.focus({ preventScroll: true }), [])
  return (
    <p ref={line} tabIndex={-1} className="font-bold outline-none">
      {children}
    </p>
  )
}
