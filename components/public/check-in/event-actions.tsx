import Link from "next/link"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { ShareAndSave } from "@/components/public/share-and-save"
import { Button } from "@/components/ui/button"
import { eventPath } from "@/lib/event-path"
import type { PublicEvent } from "@/lib/public-events"

/** What you can do about an event before the day itself, and before the doors open. */
export function EventActions({ event }: { event: PublicEvent }) {
  const retreat = event.mode === "retreat"
  return (
    <div className="grid gap-3">
      <Button size="xl" asChild>
        <Link href={retreat ? eventPath(event) : `${eventPath(event)}&going=1`}>
          <OnTheWay>{retreat ? "Sign up" : "I'm coming"}</OnTheWay>
        </Link>
      </Button>
      {!retreat && <JustComeNote />}
      {event.doorsOpen && !retreat && <HereAlready event={event} />}
      <ShareAndSave event={event} />
    </div>
  )
}

/** For whoever sets up the chairs, and is there hours before everyone else. */
export const HereAlready = ({ event }: { event: Pick<PublicEvent, "id"> }) => (
  <Button size="lg" variant="outline" asChild>
    <Link href={`/attend?event=${event.id}&here=1`}>
      <OnTheWay>I&apos;m here already</OnTheWay>
    </Link>
  </Button>
)

/** Right under "I'm coming", because that's the button a friend who was sent the link looks at. */
export function JustComeNote() {
  return (
    <p className="mb-1 text-[0.9375rem]">
      <strong className="font-extrabold">New here? Just come.</strong> You don&apos;t need an account, and someone will be there to
      welcome you.
    </p>
  )
}
