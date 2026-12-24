"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useLeaderData } from "@/components/admin/console"
import { ContactSheet, type ContactReason } from "@/components/admin/contact-sheet"
import { useRecord } from "@/components/admin/follow-up/use-record"
import { ComingUp, EventNow, NothingPlanned } from "@/components/admin/home/event-now"
import { Birthdays, SayHello } from "@/components/admin/home/people-panels"
import { callName, Chevron } from "@/components/admin/person-line"
import { TurnoutStrip } from "@/components/brand/year-strip"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import type { CarePerson, HomeResponse, PersonBrief } from "@/lib/api-types"
import { cn } from "@/lib/utils"

/** "Worship Night: 21 came, 3 for the first time." */
function howItWent({ event, firstTimers }: NonNullable<HomeResponse["last"]>): string {
  const isNew = firstTimers > 0 ? `${firstTimers} for the first time` : ""
  const came =
    (event.headcount ?? 0) > event.attended
      ? `${event.headcount} came, ${event.attended} of them on the list`
      : `${event.attended} came`
  return `${event.name}: ${[came, isNew].filter(Boolean).join(", ")}.`
}

/** What needs doing now, most pressing first. A part with nothing in it isn't shown. */
export function Home() {
  const { data, error, reload, setData } = useLeaderData<HomeResponse>("/api/admin/home", { refreshMs: 5 * 60_000 })
  const [messaging, setMessaging] = useState<{ person: PersonBrief; about: ContactReason } | null>(null)

  const show = useCallback(
    (memberId: string, latest: CarePerson["latest"]) =>
      setData(
        (old) =>
          old && {
            ...old,
            followUps: {
              ...old.followUps,
              people: old.followUps.people.map((one) => (one.memberId === memberId ? { ...one, latest } : one)),
            },
          },
      ),
    [setData],
  )
  const record = useRecord(show)

  if (!data) {
    return (
      <>
        <h1 className="sr-only">Home</h1>
        {error ? <LoadError message={error} onRetry={reload} /> : <HomeLoading />}
      </>
    )
  }

  const { today, focus, next, last, year, followUps, birthdays, checks } = data
  const hasPeople = followUps.people.length > 0 || birthdays.people.length > 0
  const focusIsOver = focus?.why === "unclosed" || (focus?.why === "today" && focus.event.doorClosedAt !== null)

  function reached() {
    const person = followUps.people.find((one) => one.memberId === messaging?.person.memberId)
    if (person && messaging?.about !== "birthday") record(person, "messaged")
  }

  return (
    <>
      <h1 className="sr-only">Home</h1>
      {error && (
        <div className="mb-4">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      {/* In the order a phone shows them. On a desktop the people move to the right. */}
      <div className={cn(
          "grid items-start gap-5",
          hasPeople ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_auto_1fr]" : "max-w-2xl",
        )}>
        <div className="min-w-0 space-y-3">
          {focus ? <EventNow focus={focus} today={today} /> : <NothingPlanned />}
          {focusIsOver && next && <ComingUp event={next} today={today} />}
        </div>

        {hasPeople && (
          <div className="min-w-0 space-y-5 lg:col-start-2 lg:row-span-3 lg:row-start-1">
            {followUps.people.length > 0 && (
              <SayHello
                {...followUps}
                today={today}
                onMessage={(person) => setMessaging({ person, about: person.kind === "first-timer" ? "welcome" : "missed" })}
              />
            )}
            {birthdays.people.length > 0 && (
              <Birthdays {...birthdays} today={today} onGreet={(person) => setMessaging({ person, about: "birthday" })} />
            )}
          </div>
        )}

        {year.length > 0 && (
          <section aria-labelledby="the-year" className="panel min-w-0 px-4 pb-5 pt-3.5 sm:px-5">
            <h2 id="the-year" className="title-lg">
              The last twelve months
            </h2>
            {last && <p className="mt-0.5 text-[15px] text-muted-foreground">{howItWent(last)}</p>}
            <TurnoutStrip points={year} today={today} className="mt-2" />
          </section>
        )}

        {checks.length > 0 && (
          <section aria-labelledby="to-tidy" className="min-w-0">
            <h2 id="to-tidy" className="title-md mb-1">
              To tidy up
            </h2>
            <ul className="divide-y-2 divide-disabled border-y-2 border-disabled text-[15px]">
              {checks.map(({ id, text, href }) => (
                <li key={id}>
                  {href ? (
                    <Link href={href} className="flex min-h-12 items-center justify-between gap-3 py-2.5 hover:text-accent">
                      {text}
                      <Chevron />
                    </Link>
                  ) : (
                    <p className="py-2.5">{text}</p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <ContactSheet
        person={messaging && { memberId: messaging.person.memberId, name: callName(messaging.person) }}
        about={messaging?.about ?? "welcome"}
        onClose={() => setMessaging(null)}
        onReached={reached}
      />
    </>
  )
}

/** The shape of the page to come, so nothing jumps when it arrives. */
function HomeLoading() {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div aria-hidden="true" className="overflow-hidden rounded-2xl border-2 border-disabled bg-card">
        <Skeleton className="h-[8.5rem] rounded-none sm:h-44" />
        <div className="space-y-3 px-4 pb-5 pt-5">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="h-12 w-1/3" />
          <Skeleton className="h-16 rounded-full sm:w-56" />
        </div>
      </div>
      <Loading label="Loading home" rows={3} />
    </div>
  )
}
