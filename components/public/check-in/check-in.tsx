"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { useEffect, useRef, useState } from "react"
import { LaceProgress } from "@/components/brand/lace"
import { Arrived } from "@/components/public/check-in/arrived"
import { CantMakeIt } from "@/components/public/check-in/cant-make-it"
import { FreshDay, isFromBefore } from "@/components/public/check-in/fresh-day"
import { FirstTimer, dropDraft, keepDraftOnlyFor } from "@/components/public/check-in/first-timer"
import { Remembered } from "@/components/public/check-in/remembered"
import { SendError } from "@/components/public/check-in/send-error"
import { TimeToRead } from "@/components/public/check-in/time-to-read"
import { EventStrip } from "@/components/public/event-hero"
import { FindMe, type Typed } from "@/components/public/find-me"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { lastSaid } from "@/lib/other-tabs"
import { noteSaid, saidOn, useCarriesOn } from "@/lib/said-here"
import { api, ApiFailure } from "@/lib/api-client"
import type { FindBy, KnownPerson, PassInfo } from "@/lib/api-types"
import type { PublicEvent } from "@/lib/public-events"
import { isBack } from "@/lib/signal"
import { toast } from "@/lib/toast"
import { useSteps } from "@/lib/use-steps"

type Stage =
  | { at: "remembered" }
  | { at: "find"; query?: string; companion?: boolean }
  | { at: "confirm"; person: KnownPerson }
  | { at: "new"; typed: Typed }
  /**
   * `known` when they filled in the card for new people, and we had them on file.
   * `foundWith` when they only looked themselves up, and whoever that number
   * belongs to was in already: it may be a brother's or a sister's.
   */
  | { at: "pass"; passes: PassInfo[]; known?: { findBy: FindBy }; foundWith?: Typed }

/** Sends one check-in. True once they're in; throws when the step should show why it failed. */
export type SendCheckIn = (url: string, body: object, who: string) => Promise<boolean>

const NOTHING_TYPED: Typed = { email: "", mobile: "" }

/** What we already know about someone who came in earlier, without asking the server again. */
const passOf = (person: KnownPerson): PassInfo => ({
  memberId: person.id,
  firstName: person.firstName,
  lastInitial: person.lastInitial,
  attendedAt: person.attendedAt ?? "",
  already: true,
  arrival: person.arrival,
  group: null,
  firstTime: false,
  mine: person.mine,
})

export interface CheckInProps {
  event: PublicEvent
  today: string
  /** The people this phone remembers. */
  remembered: KnownPerson[]
  /** Passes of those among them who are in already. */
  passes: PassInfo[]
  next: PublicEvent | null
  /** A leader is signed in here, so this is a phone that gets passed around. */
  leaderPhone: boolean
  /** They tapped "I'm new here" before getting here. */
  isNew: boolean
  /** Whose pass they asked for, among those. */
  show?: string
  /** There is somewhere to save who invited them. */
  askInviter: boolean
  /** There's another event today, so this may not be the one they're at. */
  others?: boolean
  /** The server's clock, and when something else will be on, for a page that isn't about this event only. */
  now?: number
  until?: number | null
}

/** What they had on this page, for when they come Back to it. */
interface Had {
  pass: Stage
  ownPhone: boolean
  at: number
  /** When somebody last said that they aren't there yet, by then. */
  takenBack: number
}
/** More than these, and it could be about anybody's mark. */
const MOST_TRIES = 3
/** Long enough to look at My page, and show the pass to a leader. */
const STILL_TRUE_MS = 15 * 60_000

export function CheckIn({ event, today, next, leaderPhone, isNew, show, askInviter, others = false, now, until, ...known }: CheckInProps) {
  /** Which page this is. Whoever comes Back to it finds what they had: the pass, and not the question. */
  const page = now === undefined ? undefined : `${event.id} ${now}`
  /** And not the ones that this phone has been told to forget. On weak signal the page with their names on it is still the one that Next has. */
  const forgottenHere = page && `${page}, forgotten`
  const [gone, setGone] = useState(() => saidOn<string[]>(forgottenHere) ?? [])
  const remembered = known.remembered.filter(({ id }) => !gone.includes(id))
  const passes = known.passes.filter(({ memberId }) => !gone.includes(memberId))
  useCarriesOn(page, forgottenHere)
  function forget(ids: string[]) {
    noteSaid(forgottenHere, [...gone, ...ids])
    noteSaid(page, undefined)
    setGone([...gone, ...ids])
  }
  const [had] = useState(() => {
    const had = saidOn<Had>(page)
    // Later, or once somebody has said that they aren't there yet, only the server knows if it's still true.
    return had && Date.now() - had.at < STILL_TRUE_MS && had.takenBack === lastSaid("takenBack") ? had : null
  })
  const [first] = useState<Stage>(() => {
    if (had) return had.pass
    if (isNew) return { at: "new", typed: NOTHING_TYPED }
    const shown = passes.filter((pass) => pass.memberId === show)
    if (shown.length > 0) return { at: "pass", passes: shown }
    if (remembered.length === 0) return { at: "find" }
    if (remembered.every((person) => person.state === "attended")) return { at: "pass", passes }
    return { at: "remembered" }
  })
  const steps = useSteps<Stage>(first)
  const { step } = steps
  /** The step Back can't go behind. */
  const [root, setRoot] = useState(first)
  const [moved, setMoved] = useState(had !== null)
  /** The step whose check-in is on its way. */
  const [sending, setSending] = useState<Stage | null>(null)
  /** Whether this may well be their own phone, so it's worth asking if it should remember them. */
  const [ownPhone, setOwnPhone] = useState(had?.ownPhone ?? !leaderPhone)
  /** Bumped to throw a first-timer's card away and start with an empty one. */
  const [cardNumber, setCardNumber] = useState(0)

  const current = useRef(step)
  useEffect(() => {
    current.current = step
  }, [step])

  function go(to: Stage) {
    setMoved(true)
    steps.go(to)
  }
  function finish(to: Stage) {
    setMoved(true)
    setRoot(to)
    steps.finish(to)
    // Without the number they typed. By the time somebody comes Back, the phone may be in other hands.
    const kept = to.at === "pass" && { pass: { ...to, foundWith: undefined }, ownPhone, at: Date.now(), takenBack: lastSaid("takenBack") }
    noteSaid(page, kept ? (kept satisfies Had) : undefined)
  }

  const inFlight = useRef<Stage | null>(null)
  /** Whom they checked in when the answer got lost, and when. The server may have heard one of those, and then the mark is theirs. */
  const lost = useRef<{ whom: string; at: number[] } | null>(null)
  const send: SendCheckIn = async (url, body, who) => {
    const from = step
    if (inFlight.current === from) return false
    inFlight.current = from
    setSending(from)
    const [whom, at] = [JSON.stringify("memberIds" in body ? body.memberIds : body), Date.now()]
    const before = lost.current?.whom === whom ? lost.current.at : []
    try {
      const reply = await api<{ passes: PassInfo[]; known?: boolean; findBy?: FindBy }>(url, {
        method: "POST",
        body: { eventId: event.id, ...body, ...(before.length > 0 && { triedMs: before.map((then) => at - then) }) },
      })
      lost.current = null
      // They pressed Back while it was sending, and the phone may be in someone
      // else's hands by now. Say whose it was; don't show it as theirs.
      if (current.current !== from) {
        toast.success(`Checked in: ${who}`)
        return true
      }
      finish({ at: "pass", passes: reply.passes, known: reply.known ? { findBy: reply.findBy ?? null } : undefined })
      if (reply.passes.some((pass) => !pass.already)) navigator.vibrate?.(30)
      return true
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.offline) lost.current = { whom, at: [...before, at].slice(-MOST_TRIES) }
      if (current.current === from) throw failure
      toast.error(`Not checked in: ${who}`, { description: "Go back and try again." })
      return false
    } finally {
      if (inFlight.current === from) inFlight.current = null
      setSending((now) => (now === from ? null : now))
    }
  }

  // They came Back to a pass, and a leader may have taken them off meanwhile. On a phone that knows them, the server can say so.
  const router = useRouter()
  useEffect(() => {
    let here = true
    // Without signal Next would load all of the page instead, and the pass would be gone.
    if (had) void isBack().then((yes) => yes && here && router.refresh())
    return () => void (here = false)
  }, [had, router])
  const [madeAt] = useState(now)
  const isNotTrue = now !== madeAt && step === had?.pass && step.at === "pass" && step.passes.some(({ memberId }) => remembered.some(({ id, state }) => id === memberId && state !== "attended"))
  useEffect(() => {
    if (isNotTrue) finish({ at: "remembered" })
    // Only once it's known. What it does is the same every time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNotTrue])

  function startCard(typed: Typed) {
    keepDraftOnlyFor(event.id, typed)
    go({ at: "new", typed })
  }

  function startOver() {
    dropDraft(event.id)
    setCardNumber((number) => number + 1)
  }

  function found(person: KnownPerson, typed: Typed) {
    if (person.state !== "attended") return go({ at: "confirm", person })
    finish({ at: "pass", passes: [passOf(person)], foundWith: typed })
  }

  /** How far this phone's clock is behind the server's. */
  const behind = useRef(0)
  useEffect(() => {
    if (now !== undefined) behind.current = now - Date.now()
  }, [now])
  async function nextPerson() {
    dropDraft(event.id)
    // The last one's pass has been on this phone since yesterday, or since the event before this one. Without signal the browser would only have its own error page.
    if (now !== undefined && isFromBefore({ day: today, until }, Date.now() + behind.current) && (await isBack())) return window.location.assign("/attend?here=1")
    setOwnPhone(false)
    go({ at: "find", companion: true })
  }

  function forgotten(ids: string[]) {
    forget(ids)
    toast.success("Done. This phone has forgotten you.")
    finish({ at: "find" })
  }

  const busy = sending === step
  const isRemembered = (id: string) => remembered.some((person) => person.id === id)

  return (
    <SteadyTaps>
      {/* Also on a phone that goes around at the door, while it waits for the next one. */}
      {now !== undefined && <FreshDay day={today} now={now} until={until} hold={moved && step.at !== "find"} />}
      <PublicShell back={step === root ? undefined : <BackButton onClick={steps.back} disabled={busy} />} action={null}>
        {step.at === "pass" ? (
          <Arrived
            event={event}
            next={next}
            passes={step.passes}
            known={step.known}
            announce={moved}
            remembered={step.passes.map((pass) => pass.memberId).filter(isRemembered)}
            ownPhone={ownPhone}
            onForgotten={(ids) => {
              setOwnPhone(false)
              forget(ids)
            }}
            onNotRemembered={forget}
            // The number can be the family's. The email is the other one's.
            onNotMe={step.foundWith && (() => startCard({ email: "", mobile: step.foundWith!.mobile }))}
            onNextPerson={nextPerson}
          />
        ) : (
          <div className="space-y-5">
            <div className="space-y-3.5">
              <div>
                <EventStrip event={event} today={today} />
                {others && step === root && (
                  <Link href={`/attend?pick=1${isNew ? "&new=1" : ""}&here=1`} className="link inline-flex min-h-11 items-center gap-2 text-[0.9375rem]">
                    <OnTheWay>Not this one?</OnTheWay>
                  </Link>
                )}
              </div>
              {step.at === "find" && <LaceProgress step={1} of={3} label="who you are" />}
              {step.at === "confirm" && <LaceProgress step={2} of={3} label="is this you?" />}
              {step.at === "new" && (
                <LaceProgress step={step === root ? 1 : 2} of={step === root ? 2 : 3} label="about you" />
              )}
              {step.at === "remembered" && <LaceProgress step={1} of={2} label="are you here?" />}
            </div>

            {step.at === "remembered" && (
              <Remembered
                eventId={event.id}
                people={remembered}
                announce={moved}
                busy={busy}
                onSend={send}
                onSeePass={(id) => go({ at: "pass", passes: passes.filter((pass) => pass.memberId === id) })}
                onSomeoneElse={() => go({ at: "find" })}
                onForgotten={forgotten}
              />
            )}

            {step.at === "find" && (
              <Step title={step.companion ? "Who's with you?" : "Who's checking in?"} announce={moved}>
                <FindMe
                  eventId={event.id}
                  initialQuery={step.query}
                  onFound={(person, _answers, typed) => found(person, typed)}
                  onNew={startCard}
                  newHint="First time here? You don't need an account. It takes about a minute."
                />
              </Step>
            )}

            {step.at === "confirm" && <Confirm eventId={event.id} person={step.person} busy={busy} onSend={send} onNotMe={steps.back} />}

            {step.at === "new" && (
              <FirstTimer
                key={cardNumber}
                eventId={event.id}
                typed={step.typed}
                askInviter={askInviter}
                announce={moved}
                busy={busy}
                onSend={send}
                onStartOver={startOver}
                onBeenHere={(query) => go({ at: "find", query })}
              />
            )}
          </div>
        )}
      </PublicShell>
    </SteadyTaps>
  )
}

function Confirm({
  eventId,
  person,
  busy,
  onSend,
  onNotMe,
}: {
  eventId: string
  person: KnownPerson
  busy: boolean
  onSend: SendCheckIn
  onNotMe: () => void
}) {
  const [failure, setFailure] = useState<unknown>(null)
  async function submit() {
    setFailure(null)
    try {
      await onSend("/api/attend/check-in", { memberIds: [person.id] }, person.firstName)
    } catch (error) {
      setFailure(error)
    }
  }
  return (
    <Step title="Is this you?">
      <p className="break-words rounded-2xl border-2 border-dashed border-edge bg-card px-4 py-6 text-[2.75rem] font-black leading-[0.95] tracking-[-0.03em]">
        {person.firstName} {person.lastInitial}
      </p>
      <div className="mt-5 grid gap-3">
        <SendError failure={failure} />
        <TimeToRead>
          <Button size="xl" busy={busy} busyLabel="One moment" onClick={submit}>
            Yes, I&apos;m here
          </Button>
          <Button size="lg" variant="outline" disabled={busy} onClick={onNotMe}>
            That&apos;s not me
          </Button>
          <CantMakeIt eventId={eventId} person={person} />
        </TimeToRead>
      </div>
    </Step>
  )
}
