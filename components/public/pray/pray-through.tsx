"use client"

import { useState } from "react"
import { asBigAsFits } from "@/components/public/as-big-as-fits"
import { isGlad, whatIDid } from "@/components/public/pray/glad"
import { setPrayed, usePrayed, type Prayed } from "@/components/public/pray/on-this-phone"
import { AnsweredPlate } from "@/components/public/pray/prayer-card"
import { StillLoading } from "@/components/public/still-loading"
import { useOneAtATime } from "@/components/public/use-one-at-a-time"
import { Button } from "@/components/ui/button"
import { howFar } from "@/lib/manila"
import type { Verse, WallPrayer } from "@/lib/prayer-types"
import { cn } from "@/lib/utils"

const ORDER = "ctj-pray-order"

/** The ones this phone hasn't prayed for come first. Settled when they begin, so nothing moves while they pray. */
export function beginPraying(prayers: WallPrayer[], prayed: Prayed, { instead = false }: { /** Of what's open now, so Back doesn't return to it. */ instead?: boolean } = {}) {
  const ids = [...prayers].sort((a, b) => Number(prayed.has(a)) - Number(prayed.has(b))).map((one) => one.id)
  try {
    window.sessionStorage.setItem(ORDER, JSON.stringify(ids))
  } catch {
    // Then it's the order they're in on the wall.
  }
  window.history[instead ? "replaceState" : "pushState"]({ steps: 0 }, "", "?through=1")
}

function inOrder(prayers: WallPrayer[]): WallPrayer[] {
  let ids: string[] = []
  try {
    ids = JSON.parse(window.sessionStorage.getItem(ORDER) ?? "[]") as string[]
  } catch {
    // As above.
  }
  const place = ({ id }: WallPrayer) => (ids.includes(id) ? ids.indexOf(id) : ids.length)
  return [...prayers].sort((a, b) => place(a) - place(b))
}

/**
 * One prayer at a time, in very big letters: for someone by themselves, for a
 * circle around one phone, or on the wall at a fellowship.
 */
export function PrayThrough({
  prayers: given,
  today,
  verse,
  counted = true,
  onClose,
}: {
  prayers: WallPrayer[]
  today: string
  /** To end with. */
  verse?: Verse
  /** False for what's only with the leaders: there, nobody keeps count. */
  counted?: boolean
  onClose: () => void
}) {
  const [prayers] = useState(() => inOrder(given))
  const prayed = usePrayed()
  const last = prayers.length + 1
  const { at, heading, next, back, close } = useOneAtATime({ name: "through", first: 1, last, onLeave: onClose })
  const prayer = prayers[at - 1] as WallPrayer | undefined
  /** There's something to do for this one, and whoever wrote it hears of it. */
  const canTell = counted && prayer !== undefined && !prayed.has(prayer)

  function amen() {
    // The second half of a double tap is over the next one already, which nobody has prayed for yet.
    if (next() && canTell) setPrayed(prayer, true)
  }

  return (
    <div className="on-ink flex min-h-dvh flex-col bg-foreground text-background">
      <header className="mx-auto flex h-16 w-full max-w-5xl shrink-0 items-center justify-between px-4 lg:px-8">
        <button type="button" onClick={close} aria-label="Close" className="-ml-2.5 grid size-11 place-items-center rounded-full">
          <svg viewBox="0 0 16 16" className="size-[18px]" aria-hidden="true">
            <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </button>
        {prayer && (
          <p key={at} className="text-[0.9375rem] font-bold tabular-nums text-on-ink">
            {at} of {prayers.length}
          </p>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-3 lg:px-8 lg:pt-8">
        {prayer ? (
          <Praying prayer={prayer} today={today} heading={heading} prayed={counted ? prayed : null} />
        ) : (
          <div className="max-w-2xl space-y-6">
            <div>
              <h1 ref={heading} tabIndex={-1} className="text-[clamp(3rem,7vw,5rem)] font-black leading-none tracking-[-0.03em] outline-none">
                Amen.
              </h1>
              {counted && <p className="mt-4 text-[1.1875rem] leading-relaxed">Whoever wrote these will see that somebody prayed. They won&apos;t see who.</p>}
            </div>
            {verse && (
              <figure>
                <blockquote className="text-2xl font-extrabold leading-snug text-primary lg:text-[2.25rem]">{verse.words}</blockquote>
                <figcaption className="mt-2 text-[1.0625rem] font-bold text-on-ink">{verse.reference}</figcaption>
              </figure>
            )}
          </div>
        )}
      </main>

      <nav
        aria-label="Steps"
        className="sticky bottom-0 border-t-2 border-ink-line bg-foreground px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3.5"
      >
        <div className="mx-auto flex max-w-5xl flex-wrap gap-2.5 lg:px-8">
          {at > 1 && (
            <Button variant="ink" size="icon" aria-label="Back" onClick={back} className="h-auto min-h-[4.5rem] w-14 [@media(max-height:480px)]:min-h-14">
              <svg viewBox="0 0 16 16" className="size-5" aria-hidden="true">
                <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Button>
          )}
          {canTell && (
            <Button variant="ink" size="xl" onClick={next} className="min-h-[4.5rem] min-w-fit flex-1 px-3 [@media(max-height:480px)]:min-h-14">
              Next
            </Button>
          )}
          <Button size="xl" onClick={prayer ? amen : close} className="min-h-[4.5rem] min-w-fit flex-[2] whitespace-normal px-3 [@media(max-height:480px)]:min-h-14">
            {!prayer ? "Close" : canTell ? whatIDid(prayer) : "Next"}
          </Button>
        </div>
      </nav>
      <StillLoading />
    </div>
  )
}

/** By somebody on this phone, before now. */
function whatWasDone(prayer: WallPrayer, prayed: Prayed): string | null {
  if (prayed.has(prayer)) return isGlad(prayer) ? "You thanked God for this already." : "You prayed for this already."
  return prayed.andAnswered(prayer) ? "You prayed for this." : null
}

function Praying({
  prayer,
  today,
  heading,
  prayed,
}: {
  prayer: WallPrayer
  today: string
  heading: React.RefObject<HTMLHeadingElement | null>
  prayed: Prayed | null
}) {
  const { words, day, fromLeaders, updates } = prayer
  const what = isGlad(prayer) ? "Thank God with them" : fromLeaders ? "From the leaders" : "Pray for this"
  const before = prayed && whatWasDone(prayer, prayed)
  return (
    <>
      <h1 ref={heading} tabIndex={-1} className="text-[1.0625rem] font-bold text-primary outline-none lg:text-xl">
        {what}
      </h1>
      <p className={cn("mt-3 whitespace-pre-line break-words font-extrabold tracking-[-0.01em] [text-wrap:pretty]", asBigAsFits(words))}>{words}</p>
      {updates.map((update, i) => (
        <div key={i} className="mt-7">
          {update.answered ? (
            <AnsweredPlate className="inline-block" />
          ) : (
            <p className="text-[1.0625rem] font-bold text-on-ink">Update, {howFar(update.day, today).toLowerCase()}</p>
          )}
          <p className={cn("mt-2.5 whitespace-pre-line break-words font-extrabold [text-wrap:pretty]", update.answered ? asBigAsFits(update.words) : "text-[clamp(1.25rem,2.6vw,2rem)] leading-[1.35]")}>
            {update.words}
          </p>
        </div>
      ))}
      <p className="mt-6 text-[1.0625rem] font-semibold text-on-ink">
        {howFar(day, today)}
        {before && `. ${before}`}
      </p>
    </>
  )
}
