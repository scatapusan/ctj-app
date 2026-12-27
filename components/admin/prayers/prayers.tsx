"use client"

import { useEffect } from "react"
import { useSearchParams } from "next/navigation"
import { OnTheWall, WithTheLeaders } from "@/components/admin/prayers/placed"
import { ToRead } from "@/components/admin/prayers/to-read"
import { unreadIn, usePrayers } from "@/components/admin/prayers/use-prayers"
import { setWaiting } from "@/components/admin/prayers/waiting"
import { NeedsUpdate } from "@/components/admin/disciples/needs-update"
import { PageHeader } from "@/components/admin/shell"
import { replaceInAddress } from "@/components/admin/use-opened"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** What the address calls them (?view=). */
const VIEWS = { read: "To read", leaders: "With leaders", wall: "On the wall" }
type View = keyof typeof VIEWS

/** Prayers without names: read first by a leader, then seen by everyone, or kept among the leaders. */
export function PrayersPage() {
  const prayers = usePrayers()
  const { data, error, reload } = prayers
  const wanted = useSearchParams().get("view") ?? ""
  const view: View = wanted in VIEWS ? (wanted as View) : "read"
  const waiting = data?.prayers.filter((prayer) => unreadIn(prayer).length > 0)
  const count = waiting?.length ?? 0
  const serious = waiting?.some((prayer) => prayer.serious) ?? false

  // The menu says how many too.
  useEffect(() => {
    if (data) setWaiting({ waiting: count, serious })
  }, [data, count, serious])

  if (data && !data.enabled) {
    return (
      <>
        <PageHeader title="Prayers" />
        <NeedsUpdate />
      </>
    )
  }
  return (
    <>
      <PageHeader title="Prayers" />
      <div role="group" aria-label="Show" className="mb-5 grid max-w-md grid-cols-3 rounded-full border-2 border-foreground bg-card p-1 print:hidden">
        {(Object.keys(VIEWS) as View[]).map((one) => (
          <button
            key={one}
            type="button"
            aria-pressed={one === view}
            onClick={() => replaceInAddress("view", one === "read" ? null : one)}
            className={cn("min-h-11 rounded-full px-1 text-[min(0.8125rem,4.2vw,21px)] font-extrabold min-[22.5em]:text-[min(0.9375rem,4.2vw,21px)]", one === view ? "bg-foreground text-background" : "hover:bg-secondary")}
          >
            {/* The space is a part of the word. By itself Chrome drops it, and a screen reader says "To read2". */}
            {`${VIEWS[one]} `}
            {one === "read" && count > 0 && <span className="ml-0.5 tabular-nums">{count}</span>}
          </button>
        ))}
      </div>
      {error && data && (
        <div className="mb-5">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      {!data ? (
        error ? (
          <LoadError message={error} onRetry={reload} />
        ) : (
          <div role="status" className="max-w-2xl space-y-3">
            <span className="sr-only">Loading the prayers</span>
            <Skeleton className="h-44 rounded-2xl" />
            <Skeleton className="h-16 rounded-full" />
          </div>
        )
      ) : view === "read" ? (
        <ToRead prayers={prayers} all={data.prayers} today={data.today} />
      ) : view === "leaders" ? (
        <WithTheLeaders prayers={prayers} all={data.prayers} today={data.today} />
      ) : (
        <OnTheWall prayers={prayers} all={data.prayers} today={data.today} />
      )}
    </>
  )
}
