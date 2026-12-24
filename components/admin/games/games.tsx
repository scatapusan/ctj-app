"use client"

import Link from "next/link"
import { EventSwitcher, useChosenEvent } from "@/components/admin/event-switcher"
import { EventGames } from "@/components/admin/games/event-games"
import { PageHeader } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"

/** The fun that makes a full door list worth having. */
export function Games() {
  const { events, event, choose, data, error, reload } = useChosenEvent()

  return (
    <>
      <PageHeader title="Groups and draws" />
      {event ? (
        <div className="space-y-5">
          <div className="lg:max-w-md">
            <EventSwitcher events={events} event={event} choose={choose} />
          </div>
          <EventGames key={event.id} event={event} />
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
          Groups and draws use the people who are checked in at an event.
        </Empty>
      ) : (
        <GamesLoading />
      )}
    </>
  )
}

function GamesLoading() {
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Loading who is here</span>
      <Skeleton className="h-[84px] rounded-2xl lg:max-w-md" />
      <Skeleton className="h-7 w-40" />
      <Skeleton className="h-64 rounded-2xl lg:max-w-md" />
    </div>
  )
}
