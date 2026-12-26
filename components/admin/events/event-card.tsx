import Link from "next/link"
import { DatePlate } from "@/components/brand/date-plate"
import { EventPrint } from "@/components/brand/event-print"
import { countPhrases } from "@/components/admin/events/planning"
import { Button } from "@/components/ui/button"
import { Tag } from "@/components/ui/tag"
import type { ConsoleEvent } from "@/lib/api-types"
import { checkInWindow } from "@/lib/check-in-window"
import { howFar, startTimeLabel } from "@/lib/manila"

/** The strip of print down the left of a card, with a plate on it. */
export function PrintStrip({ seed, children }: { seed: string; children: React.ReactNode }) {
  return (
    <div className="relative grid w-[5.5rem] shrink-0 place-items-center border-r-2 border-foreground">
      <EventPrint seed={seed} width={88} height={148} tile={17} pivot={0.9} className="absolute inset-0" />
      <div className="relative py-3">{children}</div>
    </div>
  )
}

/** One event in the list. The whole card opens it; the door button sits on top. */
export function EventCard({ event, today, door }: { event: ConsoleEvent; today: string; door?: boolean }) {
  const isToday = event.phase === "today"
  // A line each: run together, a narrow phone breaks the place in the middle.
  const details = event.phase === "past" ? [] : [startTimeLabel(event.startTime), event.location].filter(Boolean)
  return (
    <article className="panel relative flex overflow-hidden hover:bg-secondary">
      <PrintStrip seed={event.id}>
        <DatePlate day={event.day} size="sm" className="w-14 text-center" />
      </PrintStrip>
      <div className="flex min-w-0 flex-1 flex-col justify-center px-3.5 py-3">
        <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-muted-foreground">
          {isToday ? <Tag tone="new">Today</Tag> : howFar(event.day, today)}
          {event.mode === "retreat" && <Tag>Retreat</Tag>}
          {/* Old events are off the public pages anyway, so there the tag would say nothing. */}
          {!event.visible && checkInWindow(event.day, today) !== "over" && <Tag tone="core">Hidden</Tag>}
        </p>
        <h3 className="mt-0.5">
          <Link
            href={`/admin/events/${event.id}`}
            className="title-md line-clamp-2 break-words outline-none after:absolute after:inset-0 after:rounded-[18px] focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:outline-offset-[-3px] focus-visible:after:outline-ring"
          >
            {event.name}
          </Link>
        </h3>
        {details.map((detail) => (
          <p key={detail} className="truncate text-[15px] tabular-nums text-muted-foreground">
            {detail}
          </p>
        ))}
        {countPhrases(event).map((phrase) => (
          <p key={phrase} className="mt-0.5 text-[15px] font-bold tabular-nums [text-wrap:balance]">
            {phrase}
          </p>
        ))}
        {door && (
          <Button asChild variant={isToday ? "default" : "outline"} size="sm" className="relative mt-3 min-h-12 self-start px-5">
            <Link href={`/admin/checkin?event=${event.id}`}>Open the door</Link>
          </Button>
        )}
      </div>
    </article>
  )
}
