import Link from "next/link"
import { Suspense, use } from "react"
import { EventPrint } from "@/components/brand/event-print"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { EventActions } from "@/components/public/check-in/event-actions"
import { Chevron } from "@/components/public/check-in/chevron"
import { EventRow } from "@/components/public/check-in/event-row"
import { FreshDay } from "@/components/public/check-in/fresh-day"
import { NoEvent } from "@/components/public/check-in/no-event"
import { EventHero, WhatWeRead } from "@/components/public/event-hero"
import { InstallCard } from "@/components/public/install/install-card"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { CanWePray } from "@/components/public/pray/way-in"
import { PickALook } from "@/components/look/pick-a-look"
import { PublicShell } from "@/components/public/shell"
import { DailyVerse, verseFor } from "@/components/public/study/daily-verse"
import { Button } from "@/components/ui/button"
import type { StudyBrief } from "@/lib/api-types"
import { mayOffer } from "@/lib/install-offer"
import { manilaDay } from "@/lib/manila"
import { isToCome, lastNights, momentOf, nextChange, onNow } from "@/lib/on-now"
import { rememberedIds } from "@/lib/people-cookie"
import { getPublicEvents, howManyGoing, type PublicEvent } from "@/lib/public-events"
import { getThisWeek } from "@/lib/studies/public"
import { cn } from "@/lib/utils"

// Made fresh every time. Keeping a ready-made copy would be quicker, but this
// page gets a few visits on most days, and each visitor would be handed the one
// made for the visitor before: last Sunday's, with last Sunday's event.
export const dynamic = "force-dynamic"

/** What's on or still to come today, a fellowship before a retreat; then what's over today; then last night's, for a night that runs late; then the next one. */
function mainEvent(events: PublicEvent[], fellowships: PublicEvent[], now: Date): PublicEvent | undefined {
  const [fellowship] = onNow(fellowships, now)
  if (fellowship && isToCome(fellowship, now)) return fellowship
  return onNow(events, now)[0] ?? lastNights(fellowships, now)[0] ?? events.find((event) => event.window === "upcoming")
}

export default async function Home() {
  const now = new Date()
  const today = manilaDay(now)
  // Asked for at once, but nobody waits for it: "I'm here" is on its way before the answer is.
  const lesson = getThisWeek()
  const [events, verse, offer, remembered] = await Promise.all([getPublicEvents(now), verseFor(today), mayOffer(), rememberedIds()])
  const fellowships = events?.filter((event) => event.mode === "checkin") ?? []
  const main = events && mainEvent(events, fellowships, now)
  /** People are at the door. Nothing else gets their attention, or their signal. */
  const onToday = events === null || events.some((event) => ["on", "today"].includes(momentOf(event, now)))
  /** The morning's training and the afternoon's fellowship. The page can't know which one they're at, so it asks. */
  const oneOfMany = main?.mode === "checkin" && onNow(fellowships, now).length > 1
  const nothingOn = events !== null && !main
  /** Whoever looks at it is most likely still at home. */
  const before = main?.window === "upcoming" || Boolean(main?.doorsOpen)
  const howMany = main && before ? await howManyGoing(main.id) : null
  const more = events?.filter((event) => event !== main && event.day >= today).slice(0, 4) ?? []
  const lists = [
    { title: "Also today", events: more.filter((event) => event.day === today) },
    { title: "Coming up", events: more.filter((event) => event.day > today) },
  ].filter((list) => list.events.length > 0)

  return (
    <PublicShell tab="home" wide>
      <FreshDay day={today} now={now.getTime()} until={events && nextChange(events, now)} />
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)] gap-6 lg:items-start lg:pt-4",
          nothingOn ? "lg:max-w-xl" : "lg:grid-cols-[1.2fr_1fr] lg:gap-12",
        )}
      >
        {main ? (
          <EventHero
            event={main}
            today={today}
            // At ten past midnight the watch night isn't "Yesterday".
            soon={main.day !== today && momentOf(main, now) === "on" ? "On right now" : undefined}
            short={!before && main.mode !== "retreat"}
          >
            {howMany && <p className="mt-2 font-bold">{howMany} {main.mode === "retreat" ? "people have signed up" : "people are coming"}</p>}
          </EventHero>
        ) : (
          <NoEvent loaded={nothingOn} />
        )}

        {!nothingOn && (
          <div className="space-y-8">
            {main?.mode === "retreat" && main.day === today ? (
              <div>
                <h2 className="title-lg">Are you here?</h2>
                <p className="mt-1">Find a leader at the door. They&apos;ll check you in.</p>
              </div>
            ) : main && before ? (
              <EventActions event={main} />
            ) : (
              <div className="space-y-3">
                <ArriveButtons event={oneOfMany ? null : (main ?? null)} today={today} oneOfMany={oneOfMany} />
                {main && <WhatWeRead event={main} today={today} />}
              </div>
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
          </div>
        )}
      </div>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-12">
        <Suspense fallback={null}>
          <ThisWeek chosen={lesson} keep={!onToday} />
        </Suspense>
        <DailyVerse verse={verse} />
        <CanWePray className="lg:col-span-2" />
        <WhoWeAre />
        <section className="lg:col-span-2">
          <h2 className="title-lg">Pick your look</h2>
          <p className="mt-1.5 text-muted-foreground">It changes at once, and only on this phone.</p>
          <PickALook className="mt-3" />
        </section>
      </div>
      {offer && <InstallCard remembered={remembered.length > 0} busy={onToday} />}
    </PublicShell>
  )
}

/** For whoever got a link from a friend, and has never met us. */
const WhoWeAre = () => (
  <section className="lg:col-span-2">
    <h2 className="title-lg">New to us?</h2>
    <p className="mt-1.5 max-w-prose">
      We&apos;re the youth (12 to 22) and young adults (23 and up) of Come To Jesus Community Church of Marikina. Come to the next event, even if you
      don&apos;t know anyone yet, or have never been to a church. It&apos;s always at the top of this page.
    </p>
  </section>
)

/** The lesson the leaders chose for this week, once they've chosen one. */
function ThisWeek({ chosen, keep }: { chosen: Promise<StudyBrief | null>; /** Have it here for when there's no signal. */ keep: boolean }) {
  const lesson = use(chosen)
  if (!lesson) return null
  return (
    <section>
      {keep && <KeepForLater path={`/study/${lesson.slug}`} />}
      <h2 className="title-lg">This week&apos;s lesson</h2>
      <Link
        href={`/study/${lesson.slug}`}
        prefetch={false}
        className="mt-3 flex items-stretch overflow-hidden rounded-2xl border-2 border-edge bg-card hover:bg-secondary active:bg-secondary"
      >
        <EventPrint seed={lesson.slug} width={96} height={112} tile={16} className="w-24 shrink-0 border-r-2 border-edge" />
        <span className="flex min-w-0 flex-1 items-center gap-3 px-4 py-4">
          <span className="min-w-0 flex-1">
            <span className="title-md block break-words leading-tight">{lesson.title}</span>
            <span className="mt-1 block text-[0.9375rem] font-semibold text-muted-foreground">{lesson.passage}</span>
          </span>
          <Chevron />
        </span>
      </Link>
    </section>
  )
}

function ArriveButtons({ event, today, oneOfMany }: { event: PublicEvent | null; today: string; oneOfMany: boolean }) {
  const query = (isNew: boolean) => [event && `event=${event.id}`, isNew && "new=1"].filter(Boolean).join("&")
  return (
    <div className="grid gap-3">
      <Button size="xl" asChild>
        <Link href={`/attend?${query(false)}`}>
          <OnTheWay>I&apos;m here</OnTheWay>
        </Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link href={`/attend?${query(true)}`}>
          <OnTheWay>I&apos;m new here</OnTheWay>
        </Link>
      </Button>
      <p className="text-[0.9375rem] text-muted-foreground">
        {oneOfMany
          ? "There's more than one on today. We'll ask you which one."
          : event && event.day < today
            ? "This began last night. You can still check in."
            : "All you need is your email or cellphone number. First time? You don't need an account."}
      </p>
    </div>
  )
}
