import Link from "next/link"
import { EventActions } from "@/components/public/check-in/event-actions"
import { eventHref } from "@/components/public/check-in/event-row"
import { MyWalkLink, NoEvent } from "@/components/public/check-in/no-event"
import { EventHero, EventStrip } from "@/components/public/event-hero"
import { Button } from "@/components/ui/button"
import type { PublicEvent } from "@/lib/public-events"

export type NoCheckInReason =
  | { why: "over"; event: PublicEvent }
  | { why: "nothing-today" | "unknown" }
  | { why: "not-loaded"; retryHref: string }

function words(reason: NoCheckInReason): { title: string; line: string } {
  switch (reason.why) {
    case "over":
      return {
        title: "Tapos na ang event na 'to.",
        line: "Kung nandoon ka pero hindi ka na-check in, sabihin mo lang sa leader mo.",
      }
    case "nothing-today":
      return { title: "Wala pang fellowship ngayon.", line: "Ito ang susunod. Kita-kits!" }
    case "unknown":
      return { title: "Hindi namin makita ang event na 'to.", line: "Luma na siguro ang link o QR code." }
    case "not-loaded":
      return { title: "Hindi namin makuha ang event ngayon.", line: "Subukan mo ulit, o lumapit ka sa leader sa door." }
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
        <MyWalkLink />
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
          <a href={reason.retryHref}>Subukan ulit</a>
        </Button>
      )}

      {upcoming && (
        <section className="space-y-5">
          {(reason.why === "over" || reason.why === "unknown") && <h2 className="title-lg">Ito ang susunod</h2>}
          <EventHero event={upcoming} today={today} heading="h2" />
          <EventActions event={upcoming} />
        </section>
      )}

      {current && (
        <section className="space-y-3">
          <h2 className="title-lg">Ito ang event ngayon</h2>
          <EventStrip event={current} today={today} />
          <Button size="xl" className="w-full" asChild>
            <Link href={eventHref(current)}>{current.mode === "retreat" ? "Pumunta sa retreat" : "Mag-check in dito"}</Link>
          </Button>
        </section>
      )}
    </div>
  )
}
