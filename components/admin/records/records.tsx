"use client"

import { useState } from "react"
import Link from "next/link"
import { EventSwitcher, likelyEvent, useChosenEvent } from "@/components/admin/event-switcher"
import { EventRecords } from "@/components/admin/records/event-records"
import { PageHeader } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent } from "@/lib/api-types"
import { daysBetween, manilaDay } from "@/lib/manila"

/** In the weeks around a retreat, that's what people come here for. */
const AROUND = 45
const nearbyRetreat = (events: ConsoleEvent[]) =>
  events.find((event) => event.mode === "retreat" && Math.abs(daysBetween(manilaDay(), event.day)) <= AROUND) ?? likelyEvent(events)

export function Records() {
  const { events, event, choose, data, error, reload } = useChosenEvent({ guess: nearbyRetreat })
  const [filesOpen, setFilesOpen] = useState(false)

  return (
    <>
      <PageHeader title="Records">
        {event && event.attended + event.registered > 0 && (
          <Button variant="outline" size="sm" onClick={() => setFilesOpen(true)} aria-haspopup="dialog">
            Download files
          </Button>
        )}
      </PageHeader>
      {event ? (
        <div className="space-y-5">
          <div className="lg:max-w-md">
            <EventSwitcher events={events} event={event} choose={choose} />
          </div>
          {/* A new list for every event, so one event's people can never sit under another's name. */}
          <EventRecords
            key={event.id}
            event={event}
            filesOpen={filesOpen}
            onFilesClose={() => setFilesOpen(false)}
            onOtherEvent={choose}
            onCountsChanged={reload}
          />
        </div>
      ) : error ? (
        <LoadError message={error} onRetry={reload} />
      ) : data ? (
        <Empty
          title="No events yet"
          action={
            <Button variant="outline" asChild>
              <Link href="/admin/events">Add an event</Link>
            </Button>
          }
        >
          Once there&apos;s an event, everyone who comes or signs up is listed here.
        </Empty>
      ) : (
        <div className="space-y-5">
          <Skeleton className="h-[84px] rounded-2xl lg:max-w-md" />
          <Loading label="Loading records" rows={6} />
        </div>
      )}
    </>
  )
}
