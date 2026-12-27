import Link from "next/link"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { EventActions } from "@/components/public/check-in/event-actions"
import { MyPageLink, NoEvent } from "@/components/public/check-in/no-event"
import { EventHero, EventStrip } from "@/components/public/event-hero"
import { Button } from "@/components/ui/button"
import { eventPath } from "@/lib/event-path"
import type { PublicEvent } from "@/lib/public-events"

export type NoCheckInReason = { why: "over"; event: PublicEvent } | { why: "nothing-today" | "unknown" | "not-loaded" }

function words(reason: NoCheckInReason): { title: string; line: string } {
  switch (reason.why) {
    case "over":
      return {
        title: "This event is over.",
        line: "If you were there but didn't get checked in, just tell your leader.",
      }
    case "nothing-today":
      return { title: "There's no fellowship today.", line: "Here's the next one. See you there!" }
    case "unknown":
      return { title: "We can't find this event.", line: "The link or QR code may be an old one." }
    case "not-loaded":
      return { title: "We couldn't load the event.", line: "Try again, or go to a leader at the door." }
  }
}

/** Why there's nothing to check in to on this link, and where to go instead. */
export function NoCheckIn({
  reason,
  today,
  current,
  next,
}: {
  reason: NoCheckInReason
  today: string
  /** What's on right now, for people who scanned an old code. */
  current: PublicEvent | null
  next: PublicEvent | null
}) {
  if (reason.why === "nothing-today" && !next) {
    return (
      <div className="space-y-8">
        <NoEvent loaded />
        <MyPageLink />
      </div>
    )
  }

  const { title, line } = words(reason)
  const upcoming = current ? null : next
  return (
    <div className="space-y-5">
      {reason.why === "over" && <EventStrip event={reason.event} today={today} />}
      <div>
        <h1 className="title-xl">{title}</h1>
        <p className="mt-2 text-muted-foreground">{line}</p>
      </div>

      {reason.why === "not-loaded" && (
        <Button size="xl" className="w-full" asChild>
          {/* This same address, asked for afresh. */}
          <a href="">Try again</a>
        </Button>
      )}

      {upcoming && (
        <section className="space-y-5">
          {(reason.why === "over" || reason.why === "unknown") && <h2 className="title-lg">Here&apos;s the next one</h2>}
          <EventHero event={upcoming} today={today} heading="h2" />
          <EventActions event={upcoming} />
        </section>
      )}

      {current && (
        <section className="space-y-3">
          <h2 className="title-lg">Happening today</h2>
          <EventStrip event={current} today={today} />
          <Button size="xl" className="w-full" asChild>
            <Link href={eventPath(current)}>
              <OnTheWay>{current.mode === "retreat" ? "Go to the retreat" : "Check in here"}</OnTheWay>
            </Link>
          </Button>
        </section>
      )}
    </div>
  )
}
