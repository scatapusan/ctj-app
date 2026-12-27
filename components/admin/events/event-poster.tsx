"use client"

import Link from "next/link"
import { useLeaderData } from "@/components/admin/console"
import { Poster } from "@/components/admin/events/poster"
import type { EventsResponse } from "@/components/admin/event-switcher"
import { PageHeader } from "@/components/admin/shell"
import { whereAndWhen } from "@/components/public/event-hero"
import { LoadError } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { eventPath } from "@/lib/event-path"

/** The poster for one event: its own print, date, name and QR code. */
export function EventPoster({ id, origin }: { id: string; origin: string }) {
  // A poster stays on the wall for weeks, so it must not print a date that has since moved.
  const { data, error, reload } = useLeaderData<EventsResponse>("/api/admin/events", { refreshMs: 60_000 })
  const event = data?.events.find((one) => one.id === id)
  const back = event ? { href: `/admin/events/${id}`, label: "Back to the event" } : { href: "/admin/events", label: "Events" }
  const retreat = event?.mode === "retreat"

  return (
    <>
      <PageHeader title={data && !event ? "This event is gone" : "Poster"} back={back} />
      {!data && error && <LoadError message={error} onRetry={reload} />}
      {!data && !error && (
        <div role="status" className="max-w-[30rem]">
          <span className="sr-only">Loading the event</span>
          <Skeleton className="aspect-[210/297] rounded-lg" />
        </div>
      )}
      {data && !event && <p className="text-muted-foreground">It was deleted, or the link is wrong.</p>}
      {event && !event.visible && (
        <p className="mb-5 rounded-lg bg-secondary px-3.5 py-2.5 text-[0.9375rem] font-bold print:hidden">
          This event is hidden, so the code won&apos;t open for anyone yet.
        </p>
      )}
      {event && (
        <Poster
          content={{
            seed: event.id,
            url: origin + eventPath(event),
            title: event.name,
            details: whereAndWhen(event),
            instruction: retreat ? "Scan to sign up" : "Scan to check in",
            day: event.day,
          }}
        >
          <p>One A4 page. It prints well in black and white too.</p>
          {retreat ? (
            <p>This code is for signing up ahead. On the day, leaders mark people as they arrive.</p>
          ) : (
            <p>
              This code is only for this event.{" "}
              <Link href="/admin/events/poster" className="link">
                The door poster
              </Link>{" "}
              works for every one.
            </p>
          )}
          <p>No printer? Save the picture and send it to someone who has one.</p>
        </Poster>
      )}
    </>
  )
}
