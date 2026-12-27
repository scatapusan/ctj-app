"use client"

import { whatIDid } from "@/components/public/pray/glad"
import { setPrayed } from "@/components/public/pray/on-this-phone"
import type { WallPrayer } from "@/lib/prayer-types"
import { cn } from "@/lib/utils"

/** One tap, and another takes it back. Only this phone knows, and the one who wrote it hears that somebody did. */
export function IPrayed({ prayer, prayed, dark }: { prayer: WallPrayer; prayed: boolean; dark: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={prayed}
      onClick={() => setPrayed(prayer, !prayed)}
      className={cn(
        "-mr-1 ml-auto inline-flex min-h-11 max-w-full shrink-0 items-center gap-2 rounded-full border-2 py-1 pl-2.5 pr-4 text-left text-[0.9375rem] font-extrabold leading-tight",
        dark
          ? prayed ? "border-background bg-background text-foreground" : "border-background hover:bg-ink-line"
          : prayed ? "border-foreground bg-foreground text-background" : "border-edge bg-card hover:bg-secondary",
      )}
    >
      {/* Dashed for not yet, solid for done, as everywhere. */}
      <span
        aria-hidden="true"
        className={cn("grid size-[22px] shrink-0 place-items-center rounded-full border-2", prayed ? "border-primary bg-primary text-primary-foreground" : "border-dashed border-current")}
      >
        {prayed && (
          <svg viewBox="0 0 16 16" className="pop-in size-3.5">
            <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      {whatIDid(prayer)}
    </button>
  )
}
