"use client"

import Link from "next/link"
import { useState } from "react"
import { Pass } from "@/components/brand/pass"
import { EventHero, EventStrip, whereAndWhen } from "@/components/public/event-hero"
import { FindMe, type FoundPerson, type RetreatAnswers, type Typed } from "@/components/public/find-me"
import { AnswersForm, type SignedUp } from "@/components/public/retreat/answers-form"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { ShareAndSave } from "@/components/public/share-and-save"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { whenLong } from "@/lib/event-texts"
import { useNotesTouches } from "@/lib/last-touch"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"
import { categoryLabel } from "@/lib/types"
import { useSteps } from "@/lib/use-steps"

type RetreatStep =
  | { at: "start" }
  | { at: "form"; person: FoundPerson | null; typed?: Typed }
  | { at: "edit"; signedUp: SignedUp }
  /** At the door: they signed up before, and a leader still has to mark them. */
  | { at: "mark"; signedUp: SignedUp }
  /** `lookedUp`: found by an email or a number, which a brother may share. */
  | { at: "pass"; signedUp: SignedUp; lookedUp?: boolean }

const NOTHING_KNOWN: RetreatAnswers = { category: null, is_core: false, has_baby_photo: false, has_guardian: false }

interface RetreatFlowProps {
  event: PublicEvent
  today: string
  /** Set when a leader opened this from the door. "early" is before the day itself. */
  walkIn: "open" | "early" | null
}

export function RetreatFlow({ event, today, walkIn }: RetreatFlowProps) {
  const { step, go, back, finish } = useSteps<RetreatStep>({ at: "start" })
  /** Bumped to throw a half-finished form away and start with an empty one. */
  const [formNumber, setFormNumber] = useState(0)
  const atDoor = walkIn === "open"
  // A long form, and the big screen may be up beside it.
  useNotesTouches(walkIn !== null)

  function found(person: FoundPerson, answers: RetreatAnswers | null) {
    if (person.state === "none") return go({ at: "form", person })
    const signedUp = { person, answers: answers ?? NOTHING_KNOWN }
    if (atDoor && person.state === "registered") return go({ at: "mark", signedUp })
    go({ at: "pass", signedUp, lookedUp: true })
  }

  const findMe = (
    <FindMe
      eventId={event.id}
      submitLabel={atDoor ? "Find them" : "Continue"}
      newLabel={atDoor ? "They're new" : "I'm new here"}
      newHint={
        atDoor
          ? "Their first time, or no email or number?"
          : "First time with us? You can sign up right here, even without your own email or number."
      }
      forSomeone={atDoor}
      onFound={found}
      onNew={(typed) => go({ at: "form", person: null, typed })}
    />
  )
  const doorLink = `/admin/checkin?event=${event.id}`

  if (step.at === "pass") {
    return (
      <PublicShell wide back={step.lookedUp ? <BackButton onClick={back} /> : undefined} action={atDoor || step.lookedUp ? null : undefined}>
        <SignedUpPass
          event={event}
          signedUp={step.signedUp}
          atDoor={atDoor}
          doorLink={doorLink}
          onEdit={() => go({ at: "edit", signedUp: step.signedUp })}
          onNext={() => finish({ at: "start" })}
          onNotMe={step.lookedUp && !atDoor ? back : undefined}
        />
      </PublicShell>
    )
  }

  const start = step.at === "start"
  // At the door the big picture only pushes the search box off the screen.
  const poster = start && !atDoor
  const header = poster ? undefined : start ? <DoorLink href={doorLink} /> : <BackButton onClick={back} />
  return (
    <PublicShell wide back={header} action={poster ? undefined : null}>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <div className="lg:sticky lg:top-6">
          <EventHero
            event={event}
            today={today}
            heading={poster ? "h1" : "h2"}
            note="The time and place will be in the group chat"
            className={poster ? undefined : "hidden lg:block"}
          />
          {!poster && <EventStrip event={event} today={today} className="lg:hidden" />}
        </div>

        <div className="mt-6 lg:mt-0">
          {atDoor && (
            <p className="on-ink mb-5 rounded-xl bg-foreground px-4 py-3 font-bold leading-snug text-background">
              Walk-in: whoever you add here is checked in right away.
            </p>
          )}
          {start && atDoor && (
            <Step key="start" title="Who's walking in?" announce={false}>
              {findMe}
            </Step>
          )}
          {poster && (
            <section>
              {walkIn === "early" && (
                <p className="mb-5 rounded-xl border-2 border-dashed border-edge px-4 py-3 text-[0.9375rem] font-bold leading-snug">
                  For leaders: it isn&apos;t the day yet, so this signs people up. It doesn&apos;t check them in.
                </p>
              )}
              <h2 className="title-xl">Are you joining?</h2>
              <p className="mb-4 mt-1.5 text-muted-foreground">Let&apos;s see if we know you already.</p>
              {findMe}
            </section>
          )}

          {step.at === "form" && (
            <Step key={step.person?.id ?? "new"} {...formHeading(step.person, atDoor)}>
              <AnswersForm
                key={formNumber}
                event={event}
                person={step.person}
                typed={step.typed}
                walkIn={atDoor}
                onSent={(signedUp) => finish({ at: "pass", signedUp })}
                onNotMe={step.person ? back : undefined}
                onStartOver={() => setFormNumber((number) => number + 1)}
              />
            </Step>
          )}

          {step.at === "edit" && (
            <Step key="edit" title="Change my details" intro="Type your birthday again, so we're sure it's you.">
              <AnswersForm
                event={event}
                person={step.signedUp.person}
                onFile={step.signedUp.answers}
                onSent={(saved) => {
                  finish({ at: "pass", signedUp: { ...saved, lastName: step.signedUp.lastName } })
                  toast.success("Changes saved")
                }}
              />
            </Step>
          )}

          {step.at === "mark" && (
            <MarkArrived event={event} signedUp={step.signedUp} onMarked={(signedUp) => finish({ at: "pass", signedUp })} />
          )}
        </div>
      </div>
    </PublicShell>
  )
}

/** A leader reads the first two, whoever is signing up reads the others. */
function formHeading(person: FoundPerson | null, atDoor: boolean): { title: string; intro: string } {
  if (atDoor && person) return { title: `${person.firstName} ${person.lastInitial}`, intro: "Not signed up yet. A few questions first." }
  if (atDoor) return { title: "Someone new", intro: "A few details, then they're checked in." }
  if (person) return { title: `Hi, ${person.firstName}!`, intro: "We know you already, so there are only a few questions." }
  return { title: "Great, join us!", intro: "A few details, and you're signed up." }
}

function DoorLink({ href }: { href: string }) {
  return (
    <Link href={href} className="-ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 font-bold">
      <svg viewBox="0 0 16 16" className="size-[18px]" aria-hidden="true">
        <path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      Door list
    </Link>
  )
}

function MarkArrived({ event, signedUp, onMarked }: { event: PublicEvent; signedUp: SignedUp; onMarked: (signedUp: SignedUp) => void }) {
  const { person } = signedUp
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const here = useIsHere()

  async function mark() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const { attendedAt } = await api<{ attendedAt: string }>("/api/admin/checkin", {
        method: "POST",
        body: { eventId: event.id, memberId: person.id },
      })
      if (here.current) onMarked({ ...signedUp, person: { ...person, state: "attended", attendedAt } })
    } catch (failure) {
      const ended = failure instanceof ApiFailure && failure.status === 403
      setError(ended ? "You've been signed out. Sign in again from the door list." : messageOf(failure))
      setBusy(false)
    }
  }

  return (
    <Step title={`${person.firstName} ${person.lastInitial}`} intro="Already signed up, so there's nothing to fill in.">
      <div className="space-y-4">
        <FormError>{error}</FormError>
        <Button size="xl" className="w-full" onClick={mark} busy={busy} busyLabel="Checking in">
          Check them in
        </Button>
      </div>
    </Step>
  )
}

interface SignedUpPassProps {
  event: PublicEvent
  signedUp: SignedUp
  atDoor: boolean
  doorLink: string
  onEdit: () => void
  onNext: () => void
  onNotMe?: () => void
}

function SignedUpPass({ event, signedUp, atDoor, doorLink, onEdit, onNext, onNotMe }: SignedUpPassProps) {
  const { person, lastName, answers, known } = signedUp
  const present = person.state === "attended"
  const title = atDoor
    ? `${person.firstName} is in`
    : present
      ? `You're in, ${person.firstName}!`
      : `You're signed up, ${person.firstName}!`
  const place = whereAndWhen(event)

  return (
    <Step title={title}>
      {onNotMe && (
        <Button variant="outline" className="mb-5" onClick={onNotMe}>
          That&apos;s not me
        </Button>
      )}
      {known && (
        <p className="mb-5 rounded-xl bg-secondary px-4 py-3 text-[0.9375rem] font-bold">
          {atDoor
            ? "We had them on file already, so we kept the details we had. They can change them on My page."
            : "We had you on file already, so we kept the details we had. You can change them on My page."}
        </p>
      )}
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <Pass
          eventId={event.id}
          eventName={event.name}
          day={event.day}
          firstName={person.firstName}
          lastName={lastName ?? person.lastInitial}
          state={present ? "present" : "registered"}
          time={person.attendedAt}
          tag={categoryLabel(answers.category, answers.is_core) || null}
          note={
            !present
              ? "A leader will stamp this when you arrive."
              : atDoor
                ? "Checked in by a leader."
                : "Show this to a leader if they ask."
          }
        />
        <div className="mt-8 space-y-8 lg:mt-0">
          {atDoor && (
            <div className="grid gap-3">
              <Button size="xl" onClick={onNext}>
                Next walk-in
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href={doorLink}>Back to the door list</Link>
              </Button>
            </div>
          )}
          {!atDoor && !present && (
            <>
              <section>
                <h2 className="title-lg">On the day</h2>
                <p className="mt-1.5 text-[1.0625rem] [text-wrap:pretty]">
                  <strong className="font-extrabold">{whenLong(event.day)}</strong>
                  {place ? `, ${place}.` : ". The time and place will be in the group chat."} When you arrive, look for a leader.
                  They&apos;ll check you in.
                </p>
                <ShareAndSave event={event} primary className="mt-5" />
              </section>
              <section>
                <h2 className="title-lg">Did something change?</h2>
                <p className="mt-1.5 text-[1.0625rem] [text-wrap:pretty]">You can still change your group, guardian and photo.</p>
                <Button size="lg" variant="outline" className="mt-4 w-full" onClick={onEdit}>
                  Change my details
                </Button>
              </section>
            </>
          )}
          {!atDoor && (
            <Button variant="ghost" className="w-full" onClick={onNext}>
              Sign up someone else
            </Button>
          )}
        </div>
      </div>
    </Step>
  )
}
