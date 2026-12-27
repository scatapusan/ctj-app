"use client"

import { useCallback, useRef, useState } from "react"
import Link from "next/link"
import { useLeaderData } from "@/components/admin/console"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { howManyCame } from "@/components/admin/events/planning"
import { useRecord } from "@/components/admin/follow-up/use-record"
import { ComingUp, EventNow, NothingPlanned } from "@/components/admin/home/event-now"
import { LifelinesToday } from "@/components/admin/home/lifelines-today"
import { Birthdays, ItsBeenAWhile, SayHello } from "@/components/admin/home/people-panels"
import { callName, Chevron } from "@/components/admin/person-line"
import { PrayersToRead } from "@/components/admin/prayers/waiting"
import { useHearTalks, useSay, type Noted } from "@/components/admin/talking"
import { TurnoutStrip } from "@/components/brand/year-strip"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import type { CarePerson, HomeResponse, Met, PersonBrief, WaitingDisciple } from "@/lib/api-types"
import type { ContactReason } from "@/lib/event-texts"
import { cn } from "@/lib/utils"

/** "Worship Night: 21 came, 3 for the first time." */
const howItWent = ({ event, firstTimers }: NonNullable<HomeResponse["last"]>) =>
  `${event.name}: ${howManyCame(event)}${firstTimers > 0 ? `, ${firstTimers} for the first time` : ""}.`

/** What needs doing now, most pressing first. A part with nothing in it isn't shown. */
export function Home({ origin }: { origin: string }) {
  // How many prayers wait doesn't go up by itself: a leader in the same room would know who has just been writing.
  const { data, error, reload, setData } = useLeaderData<HomeResponse>("/api/admin/home", { refreshMs: 5 * 60_000, onReturnOnly: "prayers" })
  const [messaging, setMessaging] = useState<{ person: PersonBrief & { minor: boolean }; about: ContactReason } | null>(null)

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

  /** A talk with one of their disciples shows at once. The row stays until the next time, so an Undo has its place. */
  const say = useSay()
  /** What was there before this page heard of a talk with them, and those it has heard of since. Two can wait for their Undo at once. */
  const before = useRef(new Map<string, WaitingDisciple["talked"]>())
  const heard = useRef(new Map<string, Noted[]>())
  const showTalks = (memberId: string) =>
    setData(
      (old) =>
        old && {
          ...old,
          disciples: {
            ...old.disciples,
            people: old.disciples.people.map((one) => {
              if (one.memberId !== memberId) return one
              if (!before.current.has(memberId)) before.current.set(memberId, one.talked)
              // "Not today" can go further back than what was there.
              const talked = (heard.current.get(memberId) ?? []).reduce<WaitingDisciple["talked"]>(
                (last, { day, how }) => (day >= (last?.day ?? "") ? { day, how, by: "You" } : last),
                before.current.get(memberId) ?? null,
              )
              return { ...one, talked }
            }),
          },
        },
    )
  const others = ({ id, person }: Noted) => (heard.current.get(person.memberId) ?? []).filter((talk) => talk.id !== id)
  useHearTalks({
    noted: (talk) => {
      heard.current.set(talk.person.memberId, [...others(talk), talk])
      showTalks(talk.person.memberId)
    },
    gone: (talk) => {
      const left = others(talk)
      // It was noted on another page, so what came before it only the server knows.
      if (left.length === (heard.current.get(talk.person.memberId) ?? []).length) return void reload()
      heard.current.set(talk.person.memberId, left)
      showTalks(talk.person.memberId)
    },
  })

  const showMeeting = useCallback(
    (id: string, met: Met | null) =>
      setData(
        (old) =>
          old && {
            ...old,
            lifelinesToday: old.lifelinesToday.map((one) => {
              if (met?.lifelineId === one.id && met.day === old.today) return { ...one, met }
              // Taken back, or it was about another day after all.
              return one.met?.id === id ? { ...one, met: null } : one
            }),
          },
      ),
    [setData],
  )

  if (!data) {
    return (
      <>
        <h1 className="sr-only">Home</h1>
        {error ? <LoadError message={error} onRetry={reload} /> : <HomeLoading />}
      </>
    )
  }

  const { today, focus, next, alsoOn, last, year, followUps, birthdays, disciples, lifelinesToday, prayers, checks } = data
  // Not something to tidy up one day, so it doesn't wait at the bottom with the rest.
  const security = checks.find((check) => check.id === "security")
  const toTidy = checks.filter((check) => check !== security)
  const hasPeople = followUps.people.length > 0 || birthdays.people.length > 0 || disciples.people.length > 0
  const focusIsOver = focus?.why === "unclosed" || (focus?.why === "today" && focus.event.doorClosedAt !== null)

  const lifelines = lifelinesToday.length > 0 && <LifelinesToday lifelines={lifelinesToday} today={today} origin={origin} onMeeting={showMeeting} />
  // Tonight's Lifeline comes before an event that's days away, and after one that needs somebody now.
  const eventFirst = focus !== null && focus.why !== "next"

  function reached(how: "called" | "messaged") {
    if (!messaging) return
    const { person, about } = messaging
    const waiting = about === "welcome" || about === "missed" ? followUps.people.find((one) => one.memberId === person.memberId) : undefined
    // Follow-ups has words of its own for a message, and anyone's call or greeting is a talk.
    if (waiting && how === "messaged") record(waiting, how)
    else void say(person, how)
  }

  return (
    <>
      <h1 className="sr-only">Home</h1>
      {error && (
        <div className="mb-4">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      {security && <p className="mb-5 rounded-xl border-2 border-edge bg-secondary px-4 py-3.5 font-bold">{security.text}</p>}
      {/* In the order a phone shows them. On a desktop the people move to the right. */}
      <div className={cn(
          "grid items-start gap-5",
          hasPeople ? "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:grid-rows-[auto_auto_1fr]" : "max-w-2xl",
        )}>
        <div className="min-w-0 space-y-5">
          {prayers.serious && <PrayersToRead prayers={prayers} />}
          {!eventFirst && lifelines}
          <div className="space-y-3">
            {focus ? <EventNow focus={focus} alsoOn={alsoOn} today={today} /> : <NothingPlanned />}
            {focusIsOver && next && <ComingUp event={next} noTime={next.noTime} today={today} />}
          </div>
          {eventFirst && lifelines}
          {!prayers.serious && <PrayersToRead prayers={prayers} />}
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
            {disciples.people.length > 0 && (
              <ItsBeenAWhile {...disciples} today={today} onMessage={(person) => setMessaging({ person, about: "meet" })} onTalked={(person) => void say(person)} />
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
            {last && <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">{howItWent(last)}</p>}
            <TurnoutStrip points={year} today={today} className="mt-2" />
          </section>
        )}

        {toTidy.length > 0 && (
          <section aria-labelledby="to-tidy" className="min-w-0">
            <h2 id="to-tidy" className="title-md mb-1">
              To tidy up
            </h2>
            <ul className="divide-y-2 divide-disabled border-y-2 border-disabled text-[0.9375rem]">
              {toTidy.map(({ id, text, href }) => (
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
