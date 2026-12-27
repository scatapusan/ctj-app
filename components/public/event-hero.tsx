import Link from "next/link"
import { DatePlate } from "@/components/brand/date-plate"
import { EventPrint } from "@/components/brand/event-print"
import { PassageName } from "@/components/public/study/passage-name"
import { howSoon, weAreIn } from "@/lib/event-texts"
import { startTimeLabel } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"
import { cn } from "@/lib/utils"

type Shown = Pick<PublicEvent, "id" | "name" | "day" | "startTime" | "location">

/** '3:00 PM, CTJCC Marikina', or nothing when we don't know. */
export const whereAndWhen = (event: Pick<PublicEvent, "startTime" | "location">) =>
  [startTimeLabel(event.startTime), event.location].filter(Boolean).join(", ")

/** The event as the main thing on the page: its print, its date, its name. */
export function EventHero({
  event,
  today,
  soon = howSoon(event.day, today),
  heading: Heading = "h1",
  short,
  note,
  children,
  className,
}: {
  event: Shown & Pick<PublicEvent, "study">
  today: string
  /** 'Tomorrow'. */
  soon?: string
  heading?: "h1" | "h2"
  /** People are at the door with small phones, and the buttons to check in come under this. What we're reading can wait until after those. */
  short?: boolean
  /** Shown when there's no time or place yet. */
  note?: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  const details = whereAndWhen(event)
  return (
    <article className={cn("panel overflow-hidden", className)}>
      <div className="relative">
        <EventPrint
          seed={event.id}
          width={360}
          height={196}
          pivotAt={[0.84, 0.16]}
          className={cn("border-b-2 border-foreground lg:h-52", short ? "h-[clamp(6.25rem,min(42vw,18vh),13rem)]" : "h-[clamp(9rem,42vw,13rem)]")}
        />
        <DatePlate day={event.day} className={cn("absolute leading-none", short ? "bottom-2 left-3 lg:bottom-4 lg:left-4" : "bottom-4 left-4")} />
      </div>
      <div className={cn("px-4", short ? "pb-4 pt-3" : "pb-5 pt-4")}>
        <p className="text-[0.9375rem] font-bold text-accent">{soon}</p>
        <Heading className="title-xl mt-1 break-words">{event.name}</Heading>
        {(details || note) && <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">{details || note}</p>}
        {!short && <WhatWeRead event={event} today={today} className="-mb-2 mt-1" />}
        {children}
      </div>
    </article>
  )
}

/** The lesson or the passage, to open. */
export function WhatWeRead({ event, today, className }: { event: Pick<PublicEvent, "day" | "study">; today: string; className?: string }) {
  if (!event.study) return null
  return (
    <Link href={event.study.href} prefetch={false} className={cn("link flex min-h-11 items-center text-[1.0625rem]", className)}>
      <span>
        {/* The space is a part of the words. By itself Chrome drops it, and a screen reader says "inJohn". */}
        {`${weAreIn(event.day, today)} `}
        <PassageName passage={event.study.passage} />
      </span>
    </Link>
  )
}

/** Which event this is about, in one row, for the top of every step after the first. */
export function EventStrip({ event, today, className }: { event: Shown; today: string; className?: string }) {
  const details = whereAndWhen(event)
  return (
    <div className={cn("flex items-center gap-3 rounded-xl border-2 border-foreground bg-card p-2 pr-3", className)}>
      <div className="relative size-14 shrink-0 overflow-hidden rounded-lg border-2 border-foreground">
        <EventPrint seed={event.id} width={56} height={56} tile={13} className="h-full" />
      </div>
      <p className="min-w-0">
        <span className="line-clamp-2 font-extrabold leading-tight">{event.name}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground [text-wrap:balance]">
          {[howSoon(event.day, today), details].filter(Boolean).join(", ")}
        </span>
      </p>
    </div>
  )
}
