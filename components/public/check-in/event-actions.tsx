import Link from "next/link"
import { ShareAndSave } from "@/components/public/share-and-save"
import { Button } from "@/components/ui/button"
import { eventPath } from "@/lib/event-path"
import type { PublicEvent } from "@/lib/public-events"

/** What you can do about an event before the day itself. */
export function EventActions({ event }: { event: PublicEvent }) {
  const retreat = event.mode === "retreat"
  return (
    <div className="grid gap-3">
      <Button size="xl" asChild>
        <Link href={retreat ? eventPath(event) : `${eventPath(event)}&going=1`}>{retreat ? "Sign up" : "I'm coming"}</Link>
      </Button>
      {!retreat && <JustComeNote />}
      <ShareAndSave event={event} />
    </div>
  )
}

/** Right under "I'm coming", because that's the button a friend who was sent the link looks at. */
export function JustComeNote() {
  return (
    <p className="mb-1 text-[15px]">
      <strong className="font-extrabold">New here? Just come.</strong> You don&apos;t need an account, and someone will be there to
      welcome you.
    </p>
  )
}
