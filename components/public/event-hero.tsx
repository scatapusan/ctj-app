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
  heading: Heading = "h1",
  note,
  children,
  className,
}: {
  event: Shown & Pick<PublicEvent, "study">
  today: string
  heading?: "h1" | "h2"
  /** Shown when there's no time or place yet. */
  note?: React.ReactNode
  children?: React.ReactNode
  className?: string
}) {
  const details = whereAndWhen(event)
  return (
    <article className={cn("panel overflow-hidden", className)}>
      <div className="relative">
        <EventPrint seed={event.id} width={360} height={196} pivotAt={[0.84, 0.16]} className="h-[clamp(9rem,42vw,13rem)] border-b-2 border-foreground" />
        <DatePlate day={event.day} className="absolute bottom-4 left-4 leading-none" />
      </div>
      <div className="px-4 pb-5 pt-4">
        <p className="text-[15px] font-bold text-accent">{howSoon(event.day, today)}</p>
        <Heading className="title-xl mt-1 break-words">{event.name}</Heading>
        {(details || note) && <p className="mt-2 text-[17px] font-semibold text-muted-foreground">{details || note}</p>}
        {event.study && (
          <Link href={event.study.href} prefetch={false} className="link -mb-2 mt-1 flex min-h-11 items-center text-[17px]">
            <span>
              {weAreIn(event.day, today)} <PassageName passage={event.study.passage} />
            </span>
          </Link>
        )}
        {children}
      </div>
    </article>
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
