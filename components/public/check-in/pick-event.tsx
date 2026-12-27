import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { ArrowOnTheWay } from "@/components/public/bible/on-the-way"
import { TimeToRead } from "@/components/public/check-in/time-to-read"
import { whereAndWhen } from "@/components/public/event-hero"
import { eventPath } from "@/lib/event-path"
import { howSoon } from "@/lib/event-texts"
import type { PublicEvent } from "@/lib/public-events"

/** Two things on one day, or one that runs past midnight. The print is the same as on the poster at each door. */
export function PickEvent({
  events,
  today,
  isNew,
  here,
}: {
  events: PublicEvent[]
  today: string
  isNew: boolean
  /** They scanned the code at the door, so none of these has to ask if they're coming. */
  here: boolean
}) {
  // Sure for today. A tab that's still open at tomorrow's event has to ask again.
  const more = `${isNew ? "&new=1" : ""}${here ? "&here=1" : ""}&sure=${today}`
  return (
    <div>
      <h1 className="title-xl">Which one are you at?</h1>
      <p className="mt-2 text-muted-foreground">There&apos;s more than one. Tap yours.</p>
      <TimeToRead>
        <ul className="mt-5 space-y-5">
          {events.map((event) => (
            <li key={event.id}>
              <Link
                href={`${eventPath(event)}${event.mode === "checkin" ? more : ""}`}
                className="panel block overflow-hidden shadow-pop active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
              >
                <EventPrint seed={event.id} width={360} height={88} pivot={1.05} className="h-[5.5rem] border-b-2 border-edge" />
                <span className="block px-4 pb-4 pt-3">
                  <span className="title-lg flex items-center justify-between gap-3">
                    <span className="min-w-0 break-words">{event.name}</span>
                    <ArrowOnTheWay />
                  </span>
                  <span className="mt-1 block text-[0.9375rem] font-semibold text-muted-foreground">
                    {[event.day !== today && howSoon(event.day, today), whereAndWhen(event)].filter(Boolean).join(", ") || "Today"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </TimeToRead>
    </div>
  )
}
