import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { eventHref } from "@/components/public/check-in/event-row"
import { whereAndWhen } from "@/components/public/event-hero"
import type { PublicEvent } from "@/lib/public-events"

/** Two things on one day. The print is the same as on the poster at each door. */
export function PickEvent({ events, isNew }: { events: PublicEvent[]; isNew: boolean }) {
  return (
    <div>
      <h1 className="title-xl">Nasaan ka ngayon?</h1>
      <p className="mt-2 text-muted-foreground">Higit sa isa ang event ngayon. I-tap kung nasaan ka.</p>
      <ul className="mt-5 space-y-5">
        {events.map((event) => (
          <li key={event.id}>
            <Link
              href={`${eventHref(event)}${isNew && event.mode === "checkin" ? "&new=1" : ""}`}
              className="panel block overflow-hidden shadow-pop active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
            >
              <EventPrint seed={event.id} width={360} height={88} pivot={1.05} className="h-[5.5rem] border-b-2 border-foreground" />
              <span className="block px-4 pb-4 pt-3">
                <span className="title-lg block break-words">{event.name}</span>
                <span className="mt-1 block text-[15px] font-semibold text-muted-foreground">{whereAndWhen(event) || "Ngayon na"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
