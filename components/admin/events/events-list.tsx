"use client"

import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { useLeaderData } from "@/components/admin/console"
import { EventCard, PrintStrip } from "@/components/admin/events/event-card"
import { EventForm } from "@/components/admin/events/event-form"
import type { EventsResponse } from "@/components/admin/event-switcher"
import { Chevron } from "@/components/admin/person-line"
import { PageHeader } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/lib/toast"

export function EventsList() {
  const router = useRouter()
  const making = useSearchParams().get("new") === "1"
  const { data, error, reload } = useLeaderData<EventsResponse>("/api/admin/events")

  // Newest first from the server; what's coming reads soonest first.
  const ahead = (data?.events ?? []).filter((event) => event.phase !== "past").reverse()
  const past = (data?.events ?? []).filter((event) => event.phase === "past")
  const years = [...new Set(past.map((event) => event.day.slice(0, 4)))]
  const todays = ahead.filter((event) => event.phase === "today")
  const doors = todays.length > 0 ? todays : ahead.filter((event) => event.visible).slice(0, 1)

  // In the address, so the phone's Back button closes the form and not the page.
  const openForm = () => window.history.pushState(null, "", "?new=1")
  const closeForm = () => window.history.replaceState(null, "", window.location.pathname)

  return (
    <>
      <PageHeader title="Events">
        <Button variant={ahead.length > 0 && todays.length === 0 ? "default" : "outline"} onClick={openForm}>
          New event
        </Button>
      </PageHeader>

      {!data && error && <LoadError message={error} onRetry={reload} />}
      {!data && !error && <CardsLoading />}
      {data && (
        <div className="space-y-7">
          {error && <StaleNote message={error} onRetry={reload} />}
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-x-8">
            <section aria-labelledby="ahead">
              <h2 id="ahead" className="title-lg mb-3">
                {todays.length > 0 ? "Today and coming up" : "Coming up"}
              </h2>
              {ahead.length > 0 ? (
                <ul className="space-y-3">
                  {ahead.map((event) => (
                    <li key={event.id}>
                      <EventCard event={event} today={data.today} door={doors.includes(event)} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Nothing planned yet" action={<Button onClick={openForm}>Set the next one</Button>}>
                  People can&apos;t check in at the door until there&apos;s an event for the day.
                </Empty>
              )}
            </section>
            <DoorPosterCard />
            {past.length > 0 && (
              <section aria-labelledby="past">
                <h2 id="past" className="title-lg">
                  Past
                </h2>
                {years.map((year, i) => {
                  const events = past.filter((event) => event.day.startsWith(year))
                  return (
                    <Disclosure
                      key={year}
                      title={<span className="tabular-nums">{year}</span>}
                      detail={events.length === 1 ? "1 event" : `${events.length} events`}
                      defaultOpen={i === 0}
                    >
                      <ul className="space-y-3 pb-3">
                        {events.map((event) => (
                          <li key={event.id}>
                            <EventCard event={event} today={data.today} />
                          </li>
                        ))}
                      </ul>
                    </Disclosure>
                  )
                })}
              </section>
            )}
          </div>
        </div>
      )}

      {making && data && (
        <EventForm
          list={data}
          onClose={closeForm}
          onUnsure={reload}
          onSaved={(id) => {
            toast.success("Event created")
            router.replace(`/admin/events/${id}`)
          }}
        />
      )}
    </>
  )
}

function DoorPosterCard() {
  return (
    <Link
      href="/admin/events/poster"
      className="panel flex items-stretch overflow-hidden hover:bg-secondary lg:mt-10"
    >
      <PrintStrip seed="ctj-marikina">
        <span className="block w-14 rounded-md border-2 border-foreground bg-background py-1.5 text-center text-lg font-black leading-none">
          QR
        </span>
      </PrintStrip>
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3">
        <span className="min-w-0 flex-1">
          <span className="title-md block [text-wrap:balance]">One QR for every event</span>
          <span className="mt-0.5 block text-[15px] leading-snug text-muted-foreground">The poster for the door. Print it once.</span>
        </span>
        <Chevron />
      </span>
    </Link>
  )
}

function CardsLoading() {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Loading events</span>
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden="true" className="flex h-32 overflow-hidden rounded-2xl border-2 border-disabled bg-card">
          <Skeleton className="w-[5.5rem] rounded-none" />
          <div className="flex-1 space-y-2.5 p-4">
            <Skeleton className="h-3.5 w-1/4" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}
