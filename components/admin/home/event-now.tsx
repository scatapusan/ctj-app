"use client"

import Link from "next/link"
import { useLeaderData } from "@/components/admin/console"
import { countPhrases } from "@/components/admin/events/planning"
import { DatePlate } from "@/components/brand/date-plate"
import { EventPrint } from "@/components/brand/event-print"
import { whereAndWhen } from "@/components/public/event-hero"
import { Button } from "@/components/ui/button"
import type { ConsoleEvent, DoorMark, HomeResponse } from "@/lib/api-types"
import { isOnNow } from "@/lib/console-events"
import { relativeDay, shortDay } from "@/lib/manila"

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** Who's in, right now. Names stay on the door screen: this only counts. */
function LiveCount({ event }: { event: ConsoleEvent }) {
  const { data, error } = useLeaderData<{ marks: DoorMark[] }>(`/api/admin/checkin?eventId=${event.id}&light=1`, {
    refreshMs: 20_000,
  })
  const here = data ? data.marks.filter((mark) => mark.state === "attended").length : event.attended
  const expected = data ? data.marks.length - here : event.registered
  return (
    <p className="mt-4 flex items-center gap-3">
      <span className="text-[3.25rem] font-black leading-none tracking-[-0.03em] tabular-nums text-leaf-deep">{here}</span>
      <span className="font-extrabold leading-tight">
        {error ? "here when we last had signal" : "here so far"}
        {expected > 0 && (
          <span className="block font-semibold tabular-nums text-muted-foreground">
            {expected} {event.mode === "retreat" ? "signed up, not in yet" : "more said they're coming"}
          </span>
        )}
      </span>
    </p>
  )
}

function DoorCount({ event }: { event: ConsoleEvent }) {
  return (
    <p className="mt-3 text-[1.0625rem] font-semibold">
      The door is closed.{" "}
      {event.headcount === null
        ? `${event.attended} on the list.`
        : `${event.headcount} in the room, ${event.attended} on the list.`}
    </p>
  )
}

/** The one thing a leader most likely opened the app for. */
export function EventNow({ focus: { event, why, noTime }, alsoOn = [], today }: { focus: NonNullable<HomeResponse["focus"]>; alsoOn?: HomeResponse["alsoOn"]; today: string }) {
  const soon =
    why === "unclosed"
      ? `The door is still open from ${shortDay(event.day, today)}`
      : // At ten past midnight the watch night isn't "Yesterday".
        why === "today" && event.phase !== "today" && isOnNow(event)
        ? "On right now"
        : capital(relativeDay(event.day, today))
  const details = whereAndWhen(event)
  const closed = why === "today" && event.doorClosedAt !== null
  return (
    <section aria-labelledby="event-now" className="panel overflow-hidden">
      <div className="relative">
        <EventPrint
          seed={event.id}
          width={480}
          height={200}
          pivotAt={[0.84, 0.16]}
          className="h-[8.5rem] border-b-2 border-edge sm:h-44"
        />
        <DatePlate day={event.day} className="absolute bottom-3.5 left-4" />
      </div>
      <div className="px-4 pb-5 pt-4 sm:px-5">
        <p className="text-[0.9375rem] font-bold text-accent">{soon}</p>
        <h2 id="event-now" className="title-xl mt-1 break-words">
          {event.name}
        </h2>
        {why !== "unclosed" && details && <p className="mt-1.5 font-semibold text-muted-foreground">{details}</p>}
        {noTime && (
          <p className="mt-1.5 text-[0.9375rem]">
            It has no start time yet.{" "}
            <Link href={`/admin/events/${event.id}`} className="link">
              Add it
            </Link>
            , so the app knows from when on to check people in.
          </p>
        )}
        {why === "next" && event.registered > 0 && (
          <p className="mt-1.5 font-extrabold tabular-nums">{countPhrases(event).join(", ")}</p>
        )}

        {why === "today" && (closed ? <DoorCount event={event} /> : <LiveCount event={event} />)}
        {why === "unclosed" && (
          <p className="mt-2.5 text-[1.0625rem] font-semibold">
            How many were in the room? There {event.attended === 1 ? "is" : "are"} {event.attended} on the list.
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-3">
          {why === "today" && (
            <Button asChild size="xl" variant={closed ? "outline" : "default"} className="w-full sm:w-auto sm:px-10">
              <Link href={`/admin/checkin?event=${event.id}`}>{closed ? "Back to the door" : "Open the door"}</Link>
            </Button>
          )}
          {why === "unclosed" && (
            <Button asChild size="xl" className="w-full sm:w-auto sm:px-10">
              <Link href={`/admin/checkin?event=${event.id}&close=1`}>Close the door</Link>
            </Button>
          )}
          {why === "next" && (
            <>
              <Button asChild size="lg" className="flex-1 sm:flex-none sm:px-9">
                <Link href={`/admin/events/${event.id}`}>Share it</Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="flex-1 sm:flex-none sm:px-9">
                <Link href={`/admin/events/${event.id}/poster`}>Poster</Link>
              </Button>
            </>
          )}
        </div>
        {/* Whoever is tapped in at the wrong door is on the wrong list. */}
        {alsoOn.map(({ id, name }) => (
          <p key={id} className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t-2 border-muted pt-3">
            <span className="min-w-0 flex-1 basis-48 break-words">
              <strong className="font-extrabold">{name}</strong> is on right now too.
            </span>
            <Link href={`/admin/checkin?event=${id}`} className="link inline-flex min-h-11 items-center font-bold">
              Open that door
            </Link>
          </p>
        ))}
      </div>
    </section>
  )
}

/** The event after the main one, in a row. */
export function ComingUp({ event, noTime = false, today }: { event: ConsoleEvent; noTime?: boolean; today: string }) {
  return (
    <Link
      href={`/admin/events/${event.id}`}
      className="flex items-center gap-3.5 rounded-2xl border-2 border-edge bg-card p-2.5 pr-4 hover:bg-secondary"
    >
      <DatePlate day={event.day} size="sm" className="w-14 shrink-0 text-center" />
      <span className="min-w-0">
        <span className="block text-sm font-bold text-muted-foreground">Next, {relativeDay(event.day, today).toLowerCase()}</span>
        <span className="line-clamp-3 font-extrabold leading-tight">{event.name}</span>
        {noTime && <span className="mt-0.5 block text-sm">It has no start time yet.</span>}
      </span>
    </Link>
  )
}

export function NothingPlanned() {
  return (
    <section aria-labelledby="event-now" className="rounded-2xl border-2 border-dashed border-edge px-5 py-8">
      <h2 id="event-now" className="title-xl">
        Nothing planned yet
      </h2>
      <p className="mt-2 text-[1.0625rem] text-muted-foreground">Set a date and everyone sees it on the front page.</p>
      <Button asChild size="lg" className="mt-5">
        <Link href="/admin/events?new=1">Set the next one</Link>
      </Button>
    </section>
  )
}
