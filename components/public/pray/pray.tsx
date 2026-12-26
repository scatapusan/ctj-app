"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useOpened } from "@/components/admin/use-opened"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { useReady } from "@/components/public/check-in/use-ready"
import { tell, usePrayed, withoutName } from "@/components/public/pray/on-this-phone"
import { beginPraying, PrayThrough } from "@/components/public/pray/pray-through"
import { EmptyWall, Wall } from "@/components/public/pray/wall"
import { Write } from "@/components/public/pray/write"
import { Yours } from "@/components/public/pray/yours"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { messageOf } from "@/lib/api-client"
import type { Verse, WallResponse } from "@/lib/prayer-types"

/** The wall as it came with the page, and afresh when somebody comes back to it. */
function useWall(first: WallResponse | null) {
  const [wall, setWall] = useState(first)
  const [error, setError] = useState(first ? null : "We couldn't load the prayers.")
  const load = useCallback(async () => {
    try {
      setWall(await withoutName<WallResponse>("/api/prayers"))
      setError(null)
    } catch (failure) {
      setError(messageOf(failure))
    }
  }, [])
  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible") return
      void load()
      void tell()
    }
    void tell()
    window.addEventListener("online", back)
    document.addEventListener("visibilitychange", back)
    return () => {
      window.removeEventListener("online", back)
      document.removeEventListener("visibilitychange", back)
    }
  }, [load])
  return { wall, setWall, error, load }
}

/**
 * Praying for each other, without names. Writing and praying through them open
 * on this same page, so neither has to wait for signal.
 */
export function Pray({ first, verses }: { first: WallResponse | null; verses: { toBegin: Verse; toEnd: Verse } }) {
  const { wall, setWall, error, load } = useWall(first)
  const writing = useOpened("write")
  const through = useSearchParams().has("through")
  const ready = useReady()
  const prayed = usePrayed()
  const prayers = wall?.prayers ?? []
  const kind = writing.value === "ask" || writing.value === "thanks" ? writing.value : null
  const view = through && prayers.length > 0 ? "through" : kind ? "write" : "wall"

  // Each opens at its top, and coming back to the wall is coming back to where they were.
  const heading = useRef<HTMLHeadingElement>(null)
  const wasAt = useRef(0)
  const shown = useRef(view)
  useEffect(() => {
    const keep = () => {
      if (shown.current === "wall") wasAt.current = window.scrollY
    }
    window.addEventListener("scroll", keep, { passive: true })
    return () => window.removeEventListener("scroll", keep)
  }, [])
  useLayoutEffect(() => {
    if (shown.current === view) return
    shown.current = view
    window.scrollTo({ top: view === "wall" ? wasAt.current : 0 })
    // What they came back from has gone, and the cursor with it.
    if (view === "wall") heading.current?.focus({ preventScroll: true })
  }, [view])

  if (view === "through") {
    // Which ones come first is something only the phone knows.
    if (!ready) return <div className="min-h-dvh bg-foreground" />
    return (
      <PrayThrough
        prayers={prayers}
        today={wall!.today}
        verse={verses.toEnd}
        onClose={() => window.history.replaceState(null, "", "/pray")}
      />
    )
  }
  if (view === "write") {
    // The second half of a double tap on Send mustn't land on what comes up in its place: a number to call.
    return (
      <SteadyTaps>
        <Write
          key={kind}
          kind={kind!}
          onClose={writing.close}
          onPray={prayers.length > 0 ? () => beginPraying(prayers, prayed, { instead: true }) : null}
        />
      </SteadyTaps>
    )
  }
  return (
    <StayWithoutSignal>
      <PublicShell tab="pray" wide>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start lg:gap-12 lg:pt-4">
          <div className="space-y-5">
            <div>
              <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
                Let&apos;s pray for each other
              </h1>
              <p className="mt-2 text-[17px] text-muted-foreground">Nobody can see who wrote what, not even the leaders.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button size="xl" className="min-h-[5rem] whitespace-normal px-3 text-xl" onClick={() => writing.open("ask")}>
                Ask for prayer
              </Button>
              <Button size="xl" variant="outline" className="min-h-[5rem] whitespace-normal px-3 text-xl" onClick={() => writing.open("thanks")}>
                Thank God
              </Button>
            </div>
            {wall && <Yours today={wall.today} onGone={(id) => setWall({ ...wall, prayers: prayers.filter((one) => one.id !== id) })} />}
          </div>
          <div className="mt-8 lg:mt-0">
            {error && <LoadError message={error} onRetry={load} className="mb-5" />}
            {wall && (prayers.length > 0 ? <Wall prayers={prayers} today={wall.today} /> : <EmptyWall verse={verses.toBegin} onWrite={writing.open} />)}
          </div>
        </div>
      </PublicShell>
    </StayWithoutSignal>
  )
}
