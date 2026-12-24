import Link from "next/link"
import { eventHref } from "@/components/public/check-in/event-row"
import { ShareAndSave } from "@/components/public/share-and-save"
import { Button } from "@/components/ui/button"
import type { PublicEvent } from "@/lib/public-events"

/** What you can do about an event before the day itself. */
export function EventActions({ event }: { event: PublicEvent }) {
  const retreat = event.mode === "retreat"
  return (
    <div>
      <div className="grid gap-3">
        <Button size="xl" asChild>
          <Link href={retreat ? eventHref(event) : `${eventHref(event)}&going=1`}>{retreat ? "Sign up" : "I'm coming"}</Link>
        </Button>
        <ShareAndSave event={event} />
      </div>
      {!retreat && <JustComeNote className="mt-4" />}
    </div>
  )
}

export function JustComeNote({ className }: { className?: string }) {
  return (
    <p className={`text-[15px] text-muted-foreground ${className ?? ""}`}>
      New here? Just come. You don&apos;t need an account, and someone will be there to welcome you.
    </p>
  )
}
