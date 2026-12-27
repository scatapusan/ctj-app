"use client"

import { useState } from "react"
import { PrayingHands } from "@/components/brand/praying-hands"
import { usePrayed } from "@/components/public/pray/on-this-phone"
import { beginPraying } from "@/components/public/pray/pray-through"
import { PrayerCard } from "@/components/public/pray/prayer-card"
import { Chevron } from "@/components/public/check-in/event-row"
import { Button } from "@/components/ui/button"
import type { PrayerKind, Verse, WallPrayer } from "@/lib/prayer-types"

/** More than this is a long way down on a phone, and a lot to draw. */
const AT_FIRST = 20

/** What people wrote, once a leader has read it. */
export function Wall({ prayers, today, yours }: { prayers: WallPrayer[]; today: string; yours: React.ReactNode }) {
  const prayed = usePrayed()
  const [shown, setShown] = useState(AT_FIRST)
  return (
    <section aria-labelledby="the-wall">
      <h2 id="the-wall" className="title-lg">
        On the wall
      </h2>
      <button
        type="button"
        onClick={() => beginPraying(prayers, prayed)}
        className="mt-3 flex min-h-[4.5rem] w-full items-center gap-3.5 rounded-2xl border-2 border-foreground bg-card px-4 py-3 text-left shadow-pop hover:bg-secondary active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
      >
        <PrayingHands className="size-8 shrink-0" strokeWidth={2} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-extrabold leading-tight">Pray through them</span>
          <span className="mt-0.5 block text-[0.9375rem] font-semibold text-muted-foreground">One at a time, alone or together</span>
        </span>
        <Chevron />
      </button>
      <div className="mt-4 empty:hidden">{yours}</div>
      <ul className="mt-4 space-y-4 lg:columns-2 lg:gap-4">
        {prayers.slice(0, shown).map((prayer) => (
          <li key={prayer.id}>
            <PrayerCard prayer={prayer} prayed={prayed} today={today} />
          </li>
        ))}
      </ul>
      {shown < prayers.length && (
        <Button variant="outline" className="mt-5 w-full" onClick={() => setShown(shown + AT_FIRST)}>
          Show more
        </Button>
      )}
    </section>
  )
}

const IDEAS: [idea: string, kind: PrayerKind][] = [
  ["An exam", "ask"],
  ["Someone who's sick", "ask"],
  ["Something at home", "ask"],
  ["Something good that happened", "thanks"],
]

/** Somebody has to be the first, and that's easier with an idea. */
export function EmptyWall({ verse, onWrite }: { verse: Verse; onWrite: (kind: PrayerKind) => void }) {
  return (
    <section aria-labelledby="the-wall" className="space-y-5">
      <div>
        <h2 id="the-wall" className="title-lg">
          The wall is still empty
        </h2>
        <p className="mt-1.5 text-[1.0625rem] text-muted-foreground">You can be the first. One sentence is enough, and it can be about anything:</p>
        <ul className="mt-3.5 flex flex-wrap gap-2.5">
          {IDEAS.map(([idea, kind]) => (
            <li key={idea}>
              <button
                type="button"
                onClick={() => onWrite(kind)}
                className="min-h-12 rounded-full border-2 border-dashed border-foreground bg-card px-4 text-[1.0625rem] font-extrabold hover:border-solid hover:bg-secondary"
              >
                {idea}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <figure className="rounded-2xl bg-foreground px-5 py-5 text-background">
        <blockquote className="text-[1.625rem] font-black leading-[1.14] tracking-[-0.02em] text-primary">{verse.words}</blockquote>
        <figcaption className="mt-3 text-[1.0625rem] font-extrabold">{verse.reference}</figcaption>
      </figure>
    </section>
  )
}
