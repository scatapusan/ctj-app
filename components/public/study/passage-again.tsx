"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"

/** "Look at verse 7." The passage, one tap from any of the questions, instead of a long way back up. */
export function PassageAgain({ passage, className, children }: { passage: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="outline" size="sm" className={className} onClick={() => setOpen(true)}>
        See the passage
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={passage} size="lg">
        {children}
      </Sheet>
    </>
  )
}
