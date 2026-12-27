import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { cn } from "@/lib/utils"

/** Between events, or when we couldn't ask. The two must not read the same. */
export function NoEvent({ loaded }: { loaded: boolean }) {
  return (
    <article className="panel overflow-hidden">
      <EventPrint
        seed="ctj-marikina"
        width={360}
        height={196}
        pivotAt={[0.84, 0.16]}
        // When we couldn't ask, people may well be at the door, so the buttons under this come first.
        className={cn("border-b-2 border-foreground lg:h-52", loaded ? "h-[clamp(9rem,42vw,13rem)]" : "h-[clamp(6.25rem,min(42vw,18vh),13rem)]")}
      />
      <div className="px-4 pb-5 pt-4">
        <h1 className="title-xl">{loaded ? "Nothing on right now." : "Are you here?"}</h1>
        <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">
          {loaded
            ? "The next event isn't set yet. It'll be here as soon as it is, and in our group chat."
            : "We couldn't load today's event. Tap I'm here to try again, or go to a leader at the door."}
        </p>
      </div>
    </article>
  )
}

/** The way to someone's own page, for when there's nothing else to do here. */
export function MyPageLink() {
  return (
    <Link href="/me" className="flex items-center gap-3 border-t-2 border-dashed border-border pt-5">
      <span className="min-w-0 flex-1">
        <span className="title-md block">My page</span>
        <span className="block text-[0.9375rem] text-muted-foreground">
          The events you&apos;ve been to, and your details.
        </span>
      </span>
      <Chevron />
    </Link>
  )
}
