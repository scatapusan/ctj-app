"use client"

import Link from "next/link"
import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { PlanDone } from "@/components/public/study/plan-done"
import { nextDay, tick, usePlanTicks } from "@/components/public/study/plan-ticks"
import { Button } from "@/components/ui/button"
import { SteadyTaps } from "@/components/ui/steady-taps"
import type { PlanBrief } from "@/lib/studies/plans"

/** "I've read this", and then the way on. */
export function PlanDayRead({ plan, day, others }: { plan: PlanBrief; day: number; others: PlanBrief[] }) {
  const ticked = usePlanTicks()[plan.slug] ?? []
  const next = nextDay(plan.days, ticked, day)
  const page = `/study/plans/${plan.slug}`
  const [justNow, setJustNow] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  function tap(read: boolean) {
    // The button they tapped is gone afterwards, so the cursor goes to what took its place.
    flushSync(() => {
      tick(plan.slug, day, read)
      setJustNow(read)
    })
    box.current?.focus()
  }

  return (
    <SteadyTaps>
      {/* Tomorrow's, perhaps on the way to school. */}
      {next && <KeepForLater path={`${page}/${next}`} />}
      <div ref={box} tabIndex={-1} className="space-y-4 outline-none">
        {!ticked.includes(day) ? (
          <Button size="xl" className="w-full" onClick={() => tap(true)}>
            I&apos;ve read this
          </Button>
        ) : (
          <>
            <p role="status" className="flex items-center gap-2.5 font-extrabold">
              <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full on-ink bg-foreground text-primary">
                <svg viewBox="0 0 16 16" className="size-4">
                  <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </span>
              You&apos;ve read day {day}.
              <button type="button" onClick={() => tap(false)} className="link -my-2 ml-auto min-h-11 px-1">
                Undo
              </button>
            </p>
            {next === null ? (
              <PlanDone plan={plan} others={others} now={justNow} />
            ) : (
              <Button size="xl" className="w-full" asChild>
                <Link href={`${page}/${next}`} prefetch={false}>
                  <OnTheWay>Go on to day {next}</OnTheWay>
                </Link>
              </Button>
            )}
            <Button size="lg" variant="outline" className="w-full" asChild>
              <Link href={page} prefetch={false}>
                See all the days
              </Link>
            </Button>
          </>
        )}
      </div>
    </SteadyTaps>
  )
}
