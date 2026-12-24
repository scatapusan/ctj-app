"use client"

import Link from "next/link"
import { useState } from "react"
import { Pass } from "@/components/brand/pass"
import { EventHero, EventStrip, whereAndWhen } from "@/components/public/event-hero"
import { FindMe, type FoundPerson, type RetreatAnswers } from "@/components/public/find-me"
import { AnswersForm, type SignedUp } from "@/components/public/retreat/answers-form"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { ShareAndSave } from "@/components/public/share-and-save"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { whenLong } from "@/lib/event-texts"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"
import { categoryLabel } from "@/lib/types"
import { useSteps } from "@/lib/use-steps"

type RetreatStep =
  | { at: "start" }
  | { at: "form"; person: FoundPerson | null; typed: { email: string; mobile: string } }
  | { at: "edit"; signedUp: SignedUp }
  /** At the door: they signed up before, and a leader still has to mark them. */
  | { at: "mark"; signedUp: SignedUp }
  | { at: "pass"; signedUp: SignedUp }

const NOTHING_KNOWN: RetreatAnswers = { category: null, is_core: false, has_baby_photo: false, has_guardian: false }

interface RetreatFlowProps {
  event: PublicEvent
  today: string
  /** Set when a leader opened this from the door. "early" is before the day itself. */
  walkIn: "open" | "early" | null
}

export function RetreatFlow({ event, today, walkIn }: RetreatFlowProps) {
  const { step, go, back, finish } = useSteps<RetreatStep>({ at: "start" })
  const atDoor = walkIn === "open"

  function found(person: FoundPerson, answers: RetreatAnswers | null) {
    if (person.state === "none") return go({ at: "form", person, typed: { email: "", mobile: "" } })
    const signedUp = { person, answers: answers ?? NOTHING_KNOWN }
    go({ at: atDoor && person.state === "registered" ? "mark" : "pass", signedUp })
  }

  const findMe = (
    <FindMe
      eventId={event.id}
      submitLabel={atDoor ? "Find them" : "Sasama ako"}
      newLabel={atDoor ? "They're new" : "Bago ako dito"}
      onFound={found}
      onNew={(typed) => go({ at: "form", person: null, typed })}
    />
  )
  const doorLink = `/admin/checkin?event=${event.id}`

  if (step.at === "pass") {
    return (
      <PublicShell wide action={atDoor ? null : undefined}>
        <SignedUpPass
          event={event}
          signedUp={step.signedUp}
          atDoor={atDoor}
          doorLink={doorLink}
          onEdit={() => go({ at: "edit", signedUp: step.signedUp })}
          onNext={() => finish({ at: "start" })}
        />
      </PublicShell>
    )
  }

  const start = step.at === "start"
  // At the door the big picture only pushes the search box off the screen.
  const poster = start && !atDoor
  const header = poster ? undefined : start ? <DoorLink href={doorLink} /> : <BackButton onClick={back} label={atDoor ? "Back" : "Bumalik"} />
  return (
    <PublicShell wide back={header} action={poster ? undefined : null}>
      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-12">
        <div className="lg:sticky lg:top-6">
          <EventHero
            event={event}
            today={today}
            heading={poster ? "h1" : "h2"}
            note="Abangan sa GC ang oras at lugar"
            className={poster ? undefined : "hidden lg:block"}
          />
          {!poster && <EventStrip event={event} today={today} className="lg:hidden" />}
        </div>

        <div className="mt-6 lg:mt-0">
          {atDoor && (
            <p className="mb-5 rounded-xl bg-foreground px-4 py-3 font-bold leading-snug text-background">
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
                <p className="mb-5 rounded-xl border-2 border-dashed border-foreground px-4 py-3 text-[15px] font-bold leading-snug">
                  For leaders: it isn&apos;t the day yet, so this signs people up. It doesn&apos;t check them in.
                </p>
              )}
              <h2 className="title-xl">Sasama ka ba?</h2>
              <p className="mb-4 mt-1.5 text-muted-foreground">Hanapin muna natin kung nasa list ka na. Kung bago ka, email mo ang i-type.</p>
              {findMe}
            </section>
          )}

          {step.at === "form" && (
            <Step
              key={step.person?.id ?? "new"}
              {...formHeading(step.person, atDoor)}
            >
              <AnswersForm
                event={event}
                person={step.person}
                typed={step.typed}
                walkIn={atDoor}
                onSent={(signedUp) => finish({ at: "pass", signedUp })}
              />
            </Step>
          )}

          {step.at === "edit" && (
            <Step key="edit" title="Baguhin ang details" intro="I-type ulit ang birthday mo, para sigurado kaming ikaw 'to.">
              <AnswersForm
                event={event}
                person={step.signedUp.person}
                onFile={step.signedUp.answers}
                onSent={(saved) => {
                  finish({ at: "pass", signedUp: { ...saved, lastName: step.signedUp.lastName } })
                  toast.success("Na-save na ang changes")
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
  if (person) return { title: `Hi, ${person.firstName}!`, intro: "Kilala ka na namin, kaya ilang tanong na lang." }
  return { title: "Tara, sama ka!", intro: "Ilang details lang para masama ka sa list." }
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
}

function SignedUpPass({ event, signedUp, atDoor, doorLink, onEdit, onNext }: SignedUpPassProps) {
  const { person, lastName, answers } = signedUp
  const present = person.state === "attended"
  const title = atDoor
    ? `${person.firstName} is in`
    : present
      ? `Nandito ka na, ${person.firstName}!`
      : `Naka-list ka na, ${person.firstName}!`
  const place = whereAndWhen(event)

  return (
    <Step title={title}>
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
              ? "Tatatakan 'to ng leader pagdating mo."
              : atDoor
                ? "Checked in by a leader."
                : "Ipakita 'to sa leader kung tanungin ka."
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
                <h2 className="title-lg">Sa araw ng retreat</h2>
                <p className="mt-1.5 text-[17px] [text-wrap:pretty]">
                  <strong className="font-extrabold">{whenLong(event.day)}</strong>
                  {place ? `, ${place}.` : ". Abangan sa GC ang oras at lugar."} Pagdating mo, hanapin mo ang leader. Sila ang{" "}
                  <span className="whitespace-nowrap">magche-check in</span> sa&apos;yo.
                </p>
                <ShareAndSave event={event} primary className="mt-5" />
              </section>
              <section>
                <h2 className="title-lg">May nagbago ba?</h2>
                <p className="mt-1.5 text-[17px] [text-wrap:pretty]">Pwede mo pang palitan ang category, guardian, at photo mo.</p>
                <Button size="lg" variant="outline" className="mt-4 w-full" onClick={onEdit}>
                  Baguhin ang details
                </Button>
              </section>
            </>
          )}
          {!atDoor && (
            <Button variant="ghost" className="w-full" onClick={onNext}>
              Mag-sign up ng kasama
            </Button>
          )}
        </div>
      </div>
    </Step>
  )
}
