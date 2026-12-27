"use client"

import { useState } from "react"
import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api-client"
import type { MyCircle, MyDisciple, MyLifeline } from "@/lib/api-types"
import { lifelineInvite, meetsOn, nextMeets, WEEKDAYS } from "@/lib/discipling-rules"
import { timeShort, whenWas } from "@/lib/event-texts"
import { addDays } from "@/lib/manila"
import { ourAddress } from "@/lib/our-address"
import { tellTheGroup } from "@/lib/tell-the-group"

/** 'Bea S. and Kyla E.', with each initial on the same line as its name. */
export const list = (people: { name: string }[], type: "conjunction" | "disjunction" = "conjunction") =>
  new Intl.ListFormat("en", { type }).format(people.map((one) => one.name.replace(/ (?=\S+$)/, "\u00a0")))
/** 'Bea S.' at the end of a sentence has its period already. */
const sentence = (text: string) => text.replace(/\.?$/, ".")
/** '1 John 5:11-13', with its numbers on the same line as the book. */
const together = (passage: string) => passage.replace(/([a-z]) (?=\d)/g, "$1\u00a0").replace(/\b([123]) (?=[A-Z])/g, "$1\u00a0")
/** 'on Monday, John 15:1-8' */
const lastTime = ({ day, what }: NonNullable<MyLifeline["lastMet"]>, today: string) =>
  [whenWas(day, today), what && together(what)].filter(Boolean).join(", ")

/**
 * The people someone walks with: their Lifeline, whoever disciples them, and
 * whom they disciple. It comes first on their page, because it's the part that
 * changes every week.
 */
export function Circle({
  circle: { discipler, lifelines, disciples, thisWeek },
  today,
  leader,
  onMet,
  onTalked,
  onChangeLast,
}: {
  circle: MyCircle
  today: string
  /** A core leader or an admin, who can do more in the console. */
  leader: boolean
  /** With whom: the id of a Lifeline, or of someone they disciple. */
  onMet: (id: string) => void
  /** With whom: the id of someone they disciple. */
  onTalked: (id: string) => void
  /** The last time a Lifeline met wasn't recorded right. */
  onChangeLast: (id: string) => void
}) {
  if (!discipler && lifelines.length === 0 && disciples.length === 0) return <NobodyYet />
  return (
    <>
      {lifelines.map((lifeline) => (
        <LifelineCard
          key={lifeline.id}
          lifeline={lifeline}
          isThisWeeks={lifeline.study?.id === thisWeek?.id}
          today={today}
          onMet={() => onMet(lifeline.id)}
          onChangeLast={() => onChangeLast(lifeline.id)}
        />
      ))}
      {discipler && (
        <section aria-label="My discipler" className="panel flex items-center gap-3.5 px-4 py-3.5">
          <PersonAvatar name={discipler} />
          <p className="min-w-0 break-words text-lg font-extrabold leading-snug [text-wrap:balance]">
            {discipler} <span className="font-semibold">walks with you.</span>
          </p>
        </section>
      )}
      {disciples.length > 0 && <Disciples disciples={disciples} leader={leader} today={today} onMet={onMet} onTalked={onTalked} />}
    </>
  )
}

/** They may well have a Lifeline, so this mustn't look as if they didn't. */
export function CircleFailed({ onRetry }: { onRetry: () => Promise<void> }) {
  const [message, setMessage] = useState("We couldn't load your Lifeline just now.")
  const [busy, setBusy] = useState(false)
  async function retry() {
    setBusy(true)
    try {
      await onRetry()
    } catch (failure) {
      setMessage(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div role="alert" className="rounded-2xl border-2 border-destructive bg-card px-5 py-5 text-center">
      <p className="font-bold">{message}</p>
      <Button variant="outline" size="sm" className="mt-3" busy={busy} busyLabel="Loading" onClick={retry}>
        Try again
      </Button>
    </div>
  )
}

/** For everyone who isn't connected yet, also those who've been in a Lifeline for years that nobody has added. */
function NobodyYet() {
  return (
    <section aria-labelledby="circle" className="rounded-2xl border-2 border-dashed border-foreground px-4 pb-4 pt-3.5">
      <h2 id="circle" className="title-md">
        Want to join a Lifeline?
      </h2>
      <p className="mt-1">
        It&apos;s a small group that meets every week. Ask any leader, and they&apos;ll help you find one, or someone to walk with you.
      </p>
      <p className="mt-2 text-[0.9375rem] text-muted-foreground">In one already? It shows up here once a leader adds it.</p>
    </section>
  )
}

/** 'Mondays' over '6 PM', on a plate like an event's date. */
function When({ lifeline, today }: { lifeline: MyLifeline; today: string }) {
  const time = timeShort(lifeline.startTime)
  if (lifeline.day === null && !time) return null
  return (
    <p className="absolute bottom-3.5 left-4 rounded-lg border-2 border-foreground bg-background px-3 pb-2 pt-1.5 font-extrabold leading-none">
      {lifeline.day !== null && (
        <span className="block text-[0.9375rem]">{meetsOn(lifeline, today) ? "Today" : `${WEEKDAYS[lifeline.day]}s`}</span>
      )}
      {time && <span className="mt-1 block text-[1.75rem] font-black tabular-nums tracking-[-0.03em]">{time}</span>}
    </p>
  )
}

function LifelineCard({
  lifeline,
  isThisWeeks,
  today,
  onMet,
  onChangeLast,
}: {
  lifeline: MyLifeline
  /** They're reading what everyone is reading this week. */
  isThisWeeks: boolean
  today: string
  onMet: () => void
  onChangeLast: () => void
}) {
  const { id, name, place, leads, leaders, people, study, lastMet, onFile } = lifeline
  const metToday = lastMet?.day === today
  const count = onFile?.people.length
  /** For the group chat, about the next time. */
  const invite = () =>
    lifelineInvite(lifeline, {
      day: nextMeets(lifeline, metToday ? addDays(today, 1) : today),
      today,
      reading: study && { passage: study.passage, link: `${ourAddress()}/study/${study.slug}` },
    })
  return (
    <section aria-labelledby={`lifeline-${id}`} className="panel overflow-hidden">
      <div className="relative">
        <EventPrint seed={id} width={360} height={116} pivotAt={[0.84, 0.16]} className="h-[7.25rem] border-b-2 border-foreground" />
        <When lifeline={lifeline} today={today} />
      </div>
      <div className="px-4 pb-4 pt-3.5">
        {!/lifeline/i.test(name) && <p className="text-[0.9375rem] font-bold text-accent">My Lifeline</p>}
        <h2 id={`lifeline-${id}`} className="title-lg break-words">
          {name}
        </h2>
        {place && <p className="mt-0.5 break-words text-[1.0625rem] font-semibold text-muted-foreground">{place}</p>}
        {study && (
          <Link
            href={`/study/${study.slug}`}
            prefetch={false}
            className="mt-3 flex items-center gap-3 rounded-xl border-2 border-foreground bg-card py-2.5 pl-2.5 pr-3 hover:bg-secondary active:bg-secondary"
          >
            <span className="size-[52px] shrink-0 overflow-hidden rounded-lg border-2 border-foreground">
              <EventPrint seed={study.slug} width={52} height={52} tile={12} className="h-full" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-accent">{isThisWeeks ? "This week's lesson" : "What you're reading"}</span>
              <span className="block break-words text-[1.0625rem] font-extrabold leading-tight">{study.title}</span>
              <span className="mt-0.5 block text-sm text-muted-foreground">{study.passage}</span>
            </span>
            <Chevron />
          </Link>
        )}
        {leads && metToday && (
          <p className="mt-3 text-[1.0625rem] font-bold">
            {sentence(`You met today. ${count} ${count === 1 ? "was" : "were"} there${lastMet.what ? `, and you read ${together(lastMet.what)}` : ""}`)}
          </p>
        )}
        {leads && (
          <div className="mt-3 flex flex-wrap gap-3">
            {metToday ? (
              <Button id={`open-last-${id}`} size="lg" variant="outline" className="flex-1 px-4" aria-haspopup="dialog" onClick={onChangeLast}>
                Change who was there
              </Button>
            ) : (
              <Button id={`open-met-${id}`} size="lg" className="flex-1 px-4" aria-haspopup="dialog" onClick={onMet}>
                We met
              </Button>
            )}
            <Button size="lg" variant="outline" className="flex-1 px-4" onClick={() => void tellTheGroup(invite(), "Try again in Chrome or Safari.")}>
              Tell the group
            </Button>
          </div>
        )}
        <div className="mt-3.5 space-y-1 text-[0.9375rem]">
          {lastMet && !(leads && metToday) && <p>{sentence(`Last met ${lastTime(lastMet, today)}`)}</p>}
          {leads && lastMet && !metToday && (
            <Button id={`open-last-${id}`} variant="link" size="sm" className="-my-1 px-0" aria-haspopup="dialog" onClick={onChangeLast}>
              Change who was there
            </Button>
          )}
          {leads && metToday && (
            <Button id={`open-met-${id}`} variant="link" size="sm" className="-my-1 px-0" aria-haspopup="dialog" onClick={onMet}>
              Record another day
            </Button>
          )}
          {!leads && lifeline.day === null && <p>The day changes. Ask {leaders.length > 0 ? leaders[0].name : "a leader"} when it meets next.</p>}
          {leads && <p>{sentence(leaders.length > 0 ? `You lead it with ${list(leaders)}` : "You lead it")}</p>}
          {!leads && leaders.length > 0 && (
            <p>
              {list(leaders)} {leaders.length === 1 ? "leads" : "lead"} it.
            </p>
          )}
          {people.length > 0 && <p>{sentence(`In it with you: ${list(people)}`)}</p>}
          {leads && (
            <p>
              <Link href="/guide#leading-a-lesson-for-the-first-time" prefetch={false} className="link inline-block py-1">
                How to lead a lesson
              </Link>
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

function Disciples({
  disciples,
  leader,
  today,
  onMet,
  onTalked,
}: {
  disciples: MyDisciple[]
  leader: boolean
  today: string
  onMet: (id: string) => void
  onTalked: (id: string) => void
}) {
  const minors = disciples.filter((one) => one.minor)
  return (
    <section aria-labelledby="my-disciples" className="panel overflow-hidden">
      <h2 id="my-disciples" className="title-lg px-4 pb-2.5 pt-3.5">
        My disciples
      </h2>
      <ul className="divide-y-2 divide-disabled border-y-2 border-disabled">
        {disciples.map(({ memberId, name, talked, lastMet, next }) => (
          <li key={memberId} className="px-4 pb-1.5 pt-3.5">
            <div className="flex items-center gap-3">
              <PersonAvatar name={name} seed={memberId} />
              <div className="min-w-0 flex-1 break-words leading-snug">
                <h3 className="text-[1.0625rem] font-extrabold leading-tight">{name}</h3>
                {talked && talked.day > (lastMet?.day ?? "") && <p className="text-[0.9375rem] font-bold">Talked {whenWas(talked.day, today)}</p>}
                <p className="text-[0.9375rem] text-muted-foreground">{lastMet ? `Met ${lastTime(lastMet, today)}` : "No one-on-one yet"}</p>
              </div>
            </div>
            <div className="mb-1 mt-2.5 flex flex-wrap gap-2 pl-14 [&>*]:flex-1">
              <Button id={`open-talked-${memberId}`} variant="outline" size="sm" className="px-3" aria-haspopup="dialog" aria-label={`We talked: ${name}`} onClick={() => onTalked(memberId)}>
                We talked
              </Button>
              <Button id={`open-met-${memberId}`} variant="outline" size="sm" className="px-3" aria-haspopup="dialog" aria-label={`We met: ${name}`} onClick={() => onMet(memberId)}>
                We met
              </Button>
            </div>
            {next && (
              <Link
                href={`/study/${next.slug}`}
                prefetch={false}
                className="flex min-h-11 items-center justify-between gap-3 pl-14 text-[0.9375rem] hover:text-accent"
              >
                <span className="min-w-0 break-words">
                  Next: <span className="font-extrabold underline underline-offset-4">{next.title}</span>
                </span>
                <Chevron />
              </Link>
            )}
          </li>
        ))}
      </ul>
      <div className="space-y-1.5 px-4 pb-4 pt-3 text-[0.9375rem]">
        {minors.length > 0 && (
          <p>
            When you meet with {list(minors, "disjunction")}, make sure a parent knows, and stay where other people are around.
          </p>
        )}
        <p>
          <Link href="/guide" prefetch={false} className="link inline-block py-1">
            How to walk with someone
          </Link>
        </p>
        <p className="text-muted-foreground">
          Someone missing here?{" "}
          {leader ? (
            <>
              Add them under{" "}
              <Link href="/admin/disciples" prefetch={false} className="link inline-block py-1">
                Disciples
              </Link>
              .
            </>
          ) : (
            "Tell a leader."
          )}
        </p>
      </div>
    </section>
  )
}
