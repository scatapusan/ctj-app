"use client"

import Link from "next/link"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Pass } from "@/components/brand/pass"
import { HereAlready, JustComeNote } from "@/components/public/check-in/event-actions"
import { Forget } from "@/components/public/check-in/forget"
import { NotThereYet } from "@/components/public/check-in/not-there-yet"
import { TimeToRead } from "@/components/public/check-in/time-to-read"
import { FindMe } from "@/components/public/find-me"
import { EventReading } from "@/components/public/study/event-reading"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { FormError } from "@/components/ui/field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import { eventPath } from "@/lib/event-path"
import { weAreIn, whenNext, whenShort } from "@/lib/event-texts"
import { clockTime, daysBetween } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"
import { useSaid } from "@/lib/said-here"
import { toast } from "@/lib/toast"

const HEADING = "going-heading"
const passId = (memberId: string) => `pass-${memberId}`

/**
 * "I'm coming." Leaders learn how many to cook for, and the person gets their
 * pass early: dashed, waiting for its stamp.
 *
 * Changing your mind is one quiet tap, with no "are you sure" and no reason
 * asked. Nobody is told, and it never counts as anything.
 */
export function Going({
  event,
  today,
  poster,
  howMany,
  remembered,
  passes = [],
  leaderPhone,
  ask = false,
  page,
}: {
  event: PublicEvent
  today: string
  /** The event itself, until there's a pass to show in its place. */
  poster: React.ReactNode
  /** How many have said so, once it's enough to mention. */
  howMany: number | null
  /** The people this phone remembers who aren't in yet, and whether they've said that they're coming. */
  remembered: KnownPerson[]
  /** Those of them who are in already: they're setting up the chairs. */
  passes?: PassInfo[]
  /** A leader is signed in here, so this isn't one person's own phone. */
  leaderPhone: boolean
  /** They tapped "I'm coming" on the front page, so go straight to who they are. */
  ask?: boolean
  /** Which one this is (lib/said-here.ts). */
  page?: string
}) {
  const [people, setPeople] = useSaid(page, remembered)
  /** Those of them this phone will know next time. */
  const [kept, setKept] = useState([...remembered.map((person) => person.id), ...passes.map((pass) => pass.memberId)])
  const [sending, setSending] = useState<string | null>(null)
  const [asking, setAsking] = useState(ask && people.length === 0 && passes.length === 0)
  /** Forgotten here, and the server hasn't sent the page without them yet. */
  const [hidden, setHidden] = useState<PassInfo[] | null>(null)
  const areIn = passes === hidden ? [] : passes
  const going = people.filter((person) => person.state !== "none")
  const undecided = people.filter((person) => person.state === "none")

  // The button they tapped is gone afterwards, so take them to what replaced it.
  const goTo = useRef<string | null>(null)
  const arrive = () => {
    const place = goTo.current ? document.getElementById(goTo.current) : null
    goTo.current = null
    return place
  }

  async function say(person: KnownPerson, yes: boolean, remember = false) {
    await api("/api/attend/going", {
      method: "POST",
      body: { eventId: event.id, memberIds: [person.id], going: yes, remember },
    }).catch((failure) => {
      // It was open for days. Loaded again, the page says so too.
      if (failure instanceof ApiFailure && failure.code === "OVER") window.location.reload()
      // Somebody has checked them in since. Then "Coming" isn't true anymore, wherever it stands on this page.
      if (failure instanceof ApiFailure && failure.code === "HERE") window.location.replace(eventPath(event))
      throw failure
    })
    const now: KnownPerson = { ...person, state: yes ? "registered" : "none" }
    goTo.current = yes ? passId(person.id) : HEADING
    // On the page right away, so there's something to go to.
    flushSync(() => {
      setPeople((list) => {
        if (list.some((one) => one.id === person.id)) return list.map((one) => (one.id === person.id ? now : one))
        return yes ? [...list, now] : list
      })
      if (remember) setKept((ids) => [...new Set([...ids, person.id])])
    })
    if (!yes) {
      toast.success(`Got it. ${person.firstName} isn't coming.`, { description: "If plans change, just tap I'm coming again." })
    }
  }

  async function tap(person: KnownPerson, yes: boolean) {
    if (sending) return
    setSending(person.id)
    try {
      await say(person, yes)
      arrive()?.focus()
    } catch (failure) {
      toast.error(messageOf(failure))
    } finally {
      setSending(null)
    }
  }

  function forgotten() {
    toast.success("Done. This phone has forgotten you.")
    setPeople((list) => list.filter((person) => !kept.includes(person.id)))
    setHidden(passes)
    setKept([])
    document.getElementById(HEADING)?.focus()
  }

  // 'tomorrow', 'on Sunday, Jan 24', or 'today at 3 PM' for whoever looks before they leave home.
  const when = daysBetween(today, event.day) === 1 ? "tomorrow" : event.day === today ? whenNext(event, today) : `on ${whenShort(event.day)}`
  return (
    <div className="space-y-5">
      <div>
        <h1 id={HEADING} tabIndex={-1} className="title-xl outline-none">
          {going.length > 0 ? `See you ${when}!` : `It's ${when}.`}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {going.length > 0
            ? event.doorsOpen
              ? "Check in when you get there."
              : "Add it to your calendar so you don't forget."
            : `${howMany ? `${howMany} people are coming. Tell us if you are too` : "Tell us if you're coming"}, so we can prepare for you.`}
        </p>
      </div>

      {going.length === 0 ? (
        poster
      ) : (
        <ul className="space-y-5">
          {going.map((person) => (
            <li key={person.id} id={passId(person.id)} tabIndex={-1} className="outline-none">
              <Pass
                eventId={event.id}
                eventName={event.name}
                day={event.day}
                firstName={`${person.firstName} ${person.lastInitial}`.trim()}
                state="registered"
                starts={event.startTime}
                note="This gets stamped when you arrive."
              />
              <TimeToRead>
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-1 w-full"
                  busy={sending === person.id}
                  busyLabel="One moment"
                  onClick={() => tap(person, false)}
                >
                  I can&apos;t make it after all
                </Button>
              </TimeToRead>
            </li>
          ))}
        </ul>
      )}
      {areIn.length > 0 && (
        <ul className="space-y-2.5">
          {areIn.map((pass) => (
            <li key={pass.memberId}>
              <Link
                href={`${eventPath(event)}&here=1&pass=${pass.memberId}`}
                className="flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-edge bg-leaf px-3.5 py-2"
              >
                <span className="min-w-0">
                  <span className="block break-words text-lg font-extrabold leading-tight">
                    {pass.firstName} {pass.lastInitial}
                  </span>
                  <span className="block text-sm font-bold">Here{pass.attendedAt && ` since ${clockTime(pass.attendedAt)}`}</span>
                </span>
                <span className="flex shrink-0 items-center gap-2 text-sm font-bold underline underline-offset-4">
                  <OnTheWay>Pass</OnTheWay>
                </span>
              </Link>
              {pass.mine && <NotThereYet event={event} memberId={pass.memberId} name={pass.firstName} />}
            </li>
          ))}
        </ul>
      )}
      {/* The poster says it too, for as long as it's there. */}
      {going.length > 0 && event.study && <EventReading study={event.study} when={weAreIn(event.day, today)} />}

      <div className="grid gap-3">
        {undecided.length > 0 && (
          <TimeToRead>
            <h2 className="title-lg [overflow-wrap:anywhere]">
              {undecided.length === 1 ? `Are you coming, ${undecided[0].firstName}?` : "Who's coming?"}
            </h2>
            {undecided.map((person) => (
              <Button
                key={person.id}
                size="xl"
                className="whitespace-normal [overflow-wrap:anywhere]"
                busy={sending === person.id}
                busyLabel="One moment"
                onClick={() => tap(person, true)}
              >
                {undecided.length === 1 ? "I'm coming" : `${person.firstName} is coming`}
              </Button>
            ))}
          </TimeToRead>
        )}
        {people.length === 0 && areIn.length === 0 ? (
          <>
            <Button size="xl" onClick={() => setAsking(true)}>
              I&apos;m coming
            </Button>
            <JustComeNote />
          </>
        ) : people.length === 0 ? (
          <Button size="xl" className="whitespace-normal" onClick={() => setAsking(true)}>
            Someone else is coming
          </Button>
        ) : (
          <Button variant="outline" size="lg" className="whitespace-normal [overflow-wrap:anywhere]" onClick={() => setAsking(true)}>
            {undecided.length === 1 && going.length === 0 ? `I'm not ${undecided[0].firstName}` : "Someone else is coming too"}
          </Button>
        )}
        {event.doorsOpen && <HereAlready event={event} />}
        {kept.length > 0 && <Forget ids={kept} onForgotten={forgotten} />}
      </div>

      <Ask
        open={asking}
        onClose={() => setAsking(false)}
        eventId={event.id}
        leaderPhone={leaderPhone}
        onSay={say}
        focusAfter={arrive}
      />
    </div>
  )
}

/** Who's coming, when this phone doesn't know. */
function Ask({
  open,
  onClose,
  eventId,
  leaderPhone,
  onSay,
  focusAfter,
}: {
  open: boolean
  onClose: () => void
  eventId: string
  leaderPhone: boolean
  onSay: (person: KnownPerson, yes: boolean, remember: boolean) => Promise<void>
  focusAfter: () => HTMLElement | null
}) {
  const [person, setPerson] = useState<KnownPerson | null>(null)
  const [remember, setRemember] = useState(false)
  const [sending, setSending] = useState<"yes" | "no" | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** From another phone, or a week ago on this one. */
  const saidSo = person?.state === "registered"
  /** They're setting up the chairs, and somebody checked them in on another phone. */
  const isIn = person?.state === "attended"

  function close() {
    onClose()
    setPerson(null)
    setRemember(false)
    setError(null)
  }

  async function answer(yes: boolean) {
    if (!person || sending) return
    setSending(yes ? "yes" : "no")
    setError(null)
    try {
      await onSay(person, yes, yes && remember)
      close()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setSending(null)
    }
  }

  return (
    <Sheet open={open} onClose={close} title={person ? "Is this you?" : "Who's coming?"} size="sm" focusAfter={focusAfter}>
      {person ? (
        <TimeToRead>
          <div className="space-y-4">
            <div>
              <p className="break-words text-[2.25rem] font-black leading-none tracking-[-0.03em]">
                {person.firstName} {person.lastInitial}
              </p>
              {saidSo && <p className="mt-2 font-semibold">You&apos;ve already told us you&apos;re coming.</p>}
              {isIn && <p className="mt-2 font-semibold">You&apos;re checked in already.</p>}
            </div>
            {!leaderPhone && !isIn && (
              <CheckRow checked={remember} onCheckedChange={setRemember}>
                Remember me on this phone, so next time it&apos;s one tap
              </CheckRow>
            )}
            <FormError>{error}</FormError>
            <div className="grid gap-2.5">
              {isIn ? (
                <Button size="lg" onClick={close}>
                  Okay
                </Button>
              ) : (
                <Button size="lg" busy={sending === "yes"} busyLabel="One moment" disabled={sending === "no"} onClick={() => answer(true)}>
                  {saidSo ? "Show my pass" : "Yes, I'm coming"}
                </Button>
              )}
              {saidSo && (
                <Button variant="outline" busy={sending === "no"} busyLabel="One moment" disabled={sending === "yes"} onClick={() => answer(false)}>
                  I can&apos;t make it after all
                </Button>
              )}
              <Button variant="outline" disabled={sending !== null} onClick={() => setPerson(null)}>
                That&apos;s not me
              </Button>
            </div>
          </div>
        </TimeToRead>
      ) : (
        <FindMe eventId={eventId} onFound={setPerson} ifNew="First time? You don't need to sign up. Just come." />
      )}
    </Sheet>
  )
}
