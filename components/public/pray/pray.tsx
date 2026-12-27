"use client"

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { useReady } from "@/components/public/check-in/use-ready"
import { sendAsMuchAsAnyone, tell, usePrayed, withoutName } from "@/components/public/pray/on-this-phone"
import { beginPraying, PrayThrough } from "@/components/public/pray/pray-through"
import { HelpRow } from "@/components/public/pray/help-row"
import { kindInAddress, startWriting, useWriting, writeHref } from "@/components/public/pray/use-writing"
import { EmptyWall, Wall } from "@/components/public/pray/wall"
import { forgetDrafts, Write } from "@/components/public/pray/write"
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
      setWall(await withoutName<WallResponse>("wall"))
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
  useEffect(() => sendAsMuchAsAnyone(), [])
  const { kind, close } = useWriting()
  const through = useSearchParams().has("through")
  const ready = useReady()
  const prayed = usePrayed()
  const prayers = wall?.prayers ?? []
  const view = through && prayers.length > 0 ? "through" : kind ? "write" : "wall"

  // Each opens at its top, and coming back to the wall is coming back to where they were.
  const heading = useRef<HTMLHeadingElement>(null)
  const wasAt = useRef(0)
  const shown = useRef(view)
  useEffect(() => {
    // A page that was lost while they were writing begins at the wall too, for a moment.
    if (shown.current === "wall" && !kindInAddress()) forgetDrafts()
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
    if (!ready) return <div className="on-ink min-h-dvh bg-foreground" />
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
          onClose={close}
          onPray={prayers.length > 0 ? () => beginPraying(prayers, prayed, { instead: true }) : null}
        />
      </SteadyTaps>
    )
  }
  const yours = wall && <Yours today={wall.today} onGone={(id) => setWall({ ...wall, prayers: prayers.filter((one) => one.id !== id) })} />
  return (
    <StayWithoutSignal>
      <PublicShell tab="pray" wide>
        <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start lg:gap-12 lg:pt-4">
          <div className="space-y-5">
            <div>
              <h1 ref={heading} tabIndex={-1} className="title-xl outline-none">
                Let&apos;s pray for each other
              </h1>
              <p className="mt-2 text-[1.0625rem] text-muted-foreground">Nobody can see who wrote what, not even the leaders.</p>
            </div>
            <div className="grid grid-cols-two gap-3">
              {(["ask", "thanks"] as const).map((one) => (
                <Button key={one} size="xl" variant={one === "ask" ? "default" : "outline"} className="min-h-[5rem] whitespace-normal px-3 text-xl" asChild>
                  {/* A link, so that a tap counts before our code is here. */}
                  <a
                    data-opens-here=""
                    href={writeHref(one)}
                    onClick={(event) => {
                      event.preventDefault()
                      startWriting(one)
                    }}
                  >
                    {one === "ask" ? "Ask for prayer" : "Thank God"}
                  </a>
                </Button>
              ))}
            </div>
          </div>
          <div className="mt-8 lg:mt-0">
            {error && <LoadError message={error} onRetry={load} className="mb-5" />}
            {wall && prayers.length > 0 && <Wall prayers={prayers} today={wall.today} yours={yours} />}
            {wall && prayers.length === 0 && (
              <div className="space-y-6">
                {yours}
                <EmptyWall verse={verses.toBegin} onWrite={startWriting} />
              </div>
            )}
            <div className="mt-8">
              <HelpRow />
            </div>
          </div>
        </div>
      </PublicShell>
    </StayWithoutSignal>
  )
}
