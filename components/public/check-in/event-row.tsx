import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { timeShort, whenShort } from "@/lib/event-texts"
import type { PublicEvent } from "@/lib/public-events"

export function Chevron() {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0" aria-hidden="true">
      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Where an event is opened: retreats have their own sign-up. */
export const eventHref = (event: Pick<PublicEvent, "id" | "mode">) =>
  `${event.mode === "retreat" ? "/retreat" : "/attend"}?event=${event.id}`

/** An event further down the calendar, in one line that can be tapped. */
export function EventRow({ event, today }: { event: PublicEvent; today: string }) {
  return (
    <Link
      href={eventHref(event)}
      className="flex min-h-[72px] items-center gap-3 rounded-xl border-2 border-foreground bg-card p-2 pr-3.5 hover:bg-secondary active:bg-secondary"
    >
      <span className="size-[52px] shrink-0 overflow-hidden rounded-md border-2 border-foreground">
        <EventPrint seed={event.id} width={52} height={52} tile={12} className="h-full" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words font-extrabold leading-tight">{event.name}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">
          {[event.day === today ? "Ngayon na" : whenShort(event.day), timeShort(event.startTime)].filter(Boolean).join(", ")}
        </span>
        {event.mode === "retreat" && <span className="block text-sm font-bold text-accent">Mag-sign up</span>}
      </span>
      <Chevron />
    </Link>
  )
}
