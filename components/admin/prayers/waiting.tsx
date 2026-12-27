"use client"

import { useEffect, useSyncExternalStore } from "react"
import Link from "next/link"
import { PrayingHands } from "@/components/brand/praying-hands"
import { Chevron } from "@/components/admin/person-line"
import { api } from "@/lib/api-client"
import type { PrayersWaiting } from "@/lib/prayer-types"
import { cn } from "@/lib/utils"

/** How many wait to be read, wherever that was heard last. */
let latest: PrayersWaiting = { waiting: 0, serious: false }
const listeners = new Set<() => void>()

export function setWaiting(now: PrayersWaiting) {
  latest = now
  listeners.forEach((listener) => listener())
}

const NOTHING = latest
const useWaiting = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => latest,
    () => NOTHING,
  )

/** Beside "Prayers" in the menu. Asks when it comes up, so in the sidebar that a phone doesn't show, it doesn't ask. */
export function WaitingCount({ inSidebar = false }: { inSidebar?: boolean }) {
  const { waiting } = useWaiting()
  useEffect(() => {
    if (inSidebar && !window.matchMedia?.("(min-width: 64em)").matches) return
    // Without a number, the menu is the menu.
    api<PrayersWaiting>("/api/admin/prayers/waiting").then(setWaiting, () => {})
  }, [inSidebar])
  if (waiting === 0) return null
  return (
    <span className="ml-auto rounded-full bg-primary px-2.5 py-0.5 text-[0.9375rem] font-extrabold tabular-nums text-primary-foreground">
      {waiting}
      <span className="sr-only"> to read</span>
    </span>
  )
}

/** On Home, when there are any. */
export function PrayersToRead({ prayers: { waiting, serious } }: { prayers: PrayersWaiting }) {
  useEffect(() => setWaiting({ waiting, serious }), [waiting, serious])
  if (waiting === 0) return null
  return (
    <Link
      href="/admin/prayers"
      className={cn(
        "flex min-h-16 items-center gap-3.5 rounded-2xl border-2 border-edge px-4 py-3 hover:bg-secondary",
        serious ? "bg-primary text-primary-foreground hover:bg-primary-hover" : "bg-card",
      )}
    >
      <PrayingHands className="size-7 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-extrabold leading-tight">{waiting === 1 ? "1 prayer to read" : `${waiting} prayers to read`}</span>
        <span className={cn("block text-[0.9375rem] font-semibold", !serious && "text-muted-foreground")}>
          {serious ? "One may be serious. Please read it now." : "Nobody sees them before one of us has."}
        </span>
      </span>
      <Chevron />
    </Link>
  )
}
