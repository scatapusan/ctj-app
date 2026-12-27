"use client"

import { useState } from "react"
import { Chevron } from "@/components/public/check-in/event-row"
import { GetHelp } from "@/components/public/pray/get-help"
import { Sheet } from "@/components/ui/sheet"

/**
 * The way to the numbers, for everyone, whatever they write. The list of words in
 * lib/prayer-words.ts brings them up by itself, but a scared kid writes in hints,
 * and no list knows all of those.
 */
export function HelpRow() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border-2 border-border bg-card px-4 py-3 text-left hover:border-foreground active:bg-secondary"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-snug">Is someone hurting you, or do you want to hurt yourself?</span>
          <span className="mt-0.5 block text-[0.9375rem] text-muted-foreground">See who you can call right now.</span>
        </span>
        <Chevron />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Who you can call">
        <GetHelp />
      </Sheet>
    </>
  )
}
