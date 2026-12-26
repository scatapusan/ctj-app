import Link from "next/link"
import { EventActions } from "@/components/public/check-in/event-actions"
import { EventRow } from "@/components/public/check-in/event-row"
import { FreshDay } from "@/components/public/check-in/fresh-day"
import { MyPageLink, NoEvent } from "@/components/public/check-in/no-event"
import { EventHero } from "@/components/public/event-hero"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { manilaDay } from "@/lib/manila"
import { getPublicEvents, howManyGoing, type PublicEvent } from "@/lib/public-events"
import { cn } from "@/lib/utils"

// Made fresh every time. Keeping a ready-made copy would be quicker, but this
// page gets a few visits on most days, and each visitor would be handed the one
// made for the visitor before: last Sunday's, with last Sunday's event.
export const dynamic = "force-dynamic"

/** Today's first, a fellowship before a retreat; then last night's, for a night that runs late; then the next one. */
function mainEvent(events: PublicEvent[], today: string): PublicEvent | undefined {
  const onToday = events.filter((event) => event.day === today)
  return (
    onToday.find((event) => event.mode === "checkin") ??
    onToday[0] ??
    events.find((event) => event.mode === "checkin" && event.window === "open") ??
    events.find((event) => event.window === "upcoming")
  )
}

export default async function Home() {
  const today = manilaDay()
  const events = await getPublicEvents(today)
  const main = events && mainEvent(events, today)
  const nothingOn = events !== null && !main
  const howMany = main?.window === "upcoming" ? await howManyGoing(main.id) : null
  const more = events?.filter((event) => event !== main && event.day >= today).slice(0, 4) ?? []
  const lists = [
    { title: "Also today", events: more.filter((event) => event.day === today) },
    { title: "Coming up", events: more.filter((event) => event.day > today) },
  ].filter((list) => list.events.length > 0)

  return (
    <PublicShell wide>
      <FreshDay day={today} />
      <div
        className={cn(
          "grid gap-6 lg:items-start lg:pt-4",
          nothingOn ? "lg:max-w-xl" : "lg:grid-cols-[1.2fr_1fr] lg:gap-12",
        )}
      >
        {main ? (
          <EventHero event={main} today={today}>
            {howMany && <p className="mt-2 font-bold">{howMany} {main.mode === "retreat" ? "people have signed up" : "people are coming"}</p>}
          </EventHero>
        ) : (
          <NoEvent loaded={nothingOn} />
        )}

        <div className="space-y-8">
          {main?.mode === "retreat" && main.day === today ? (
            <div>
              <h2 className="title-lg">Are you here?</h2>
              <p className="mt-1">Find a leader at the door. They&apos;ll check you in.</p>
            </div>
          ) : main?.window === "upcoming" ? (
            <EventActions event={main} />
          ) : (
            !nothingOn && <ArriveButtons event={main ?? null} today={today} />
          )}

          {lists.map(({ title, events }) => (
            <section key={title}>
              <h2 className="title-lg">{title}</h2>
              <ul className="mt-3 space-y-2.5">
                {events.map((event) => (
                  <li key={event.id}>
                    <EventRow event={event} today={today} />
                  </li>
                ))}
              </ul>
            </section>
          ))}

          <MyPageLink />
        </div>
      </div>
    </PublicShell>
  )
}

function ArriveButtons({ event, today }: { event: PublicEvent | null; today: string }) {
  const query = (isNew: boolean) => [event && `event=${event.id}`, isNew && "new=1"].filter(Boolean).join("&")
  return (
    <div className="grid gap-3">
      <Button size="xl" asChild>
        <Link href={`/attend?${query(false)}`}>I&apos;m here</Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link href={`/attend?${query(true)}`}>I&apos;m new here</Link>
      </Button>
      <p className="text-[15px] text-muted-foreground">
        {event && event.day < today
          ? "This started yesterday, but you can still check in."
          : "All you need is your email or cellphone number. First time? You don't need an account."}
      </p>
    </div>
  )
}
