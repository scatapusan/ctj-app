"use client"

import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { LaceProgress } from "@/components/brand/lace"
import { Arrived } from "@/components/public/check-in/arrived"
import { FirstTimer, dropDraft, keepDraftOnlyFor, type Typed } from "@/components/public/check-in/first-timer"
import { Remembered } from "@/components/public/check-in/remembered"
import { SendError } from "@/components/public/check-in/send-error"
import { EventStrip } from "@/components/public/event-hero"
import { FindMe } from "@/components/public/find-me"
import { BackButton, PublicShell } from "@/components/public/shell"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { api } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"
import { useSteps } from "@/lib/use-steps"

type Stage =
  | { at: "remembered" }
  | { at: "find"; query?: string; companion?: boolean }
  | { at: "confirm"; person: KnownPerson }
  | { at: "new"; typed: Typed }
  | { at: "pass"; passes: PassInfo[]; known: boolean }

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
  steps: 0,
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
  /** They tapped "Bago ako dito" before getting here. */
  isNew: boolean
  /** There is somewhere to save who invited them. */
  askInviter: boolean
}

export function CheckIn({ event, today, remembered, passes, next, leaderPhone, isNew, askInviter }: CheckInProps) {
  const router = useRouter()
  const [first] = useState<Stage>(() => {
    if (isNew) return { at: "new", typed: NOTHING_TYPED }
    if (remembered.length === 0) return { at: "find" }
    if (remembered.every((person) => person.state === "attended")) return { at: "pass", passes, known: false }
    return { at: "remembered" }
  })
  const steps = useSteps<Stage>(first)
  const { step } = steps
  /** The step Back can't go behind. */
  const [root, setRoot] = useState(first)
  const [moved, setMoved] = useState(false)
  /** The step whose check-in is on its way. */
  const [sending, setSending] = useState<Stage | null>(null)
  /** They've gone on to check in a companion, so whose phone this is isn't clear any more. */
  const [shared, setShared] = useState(false)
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
  }

  const inFlight = useRef<Stage | null>(null)
  const send: SendCheckIn = async (url, body, who) => {
    const from = step
    if (inFlight.current === from) return false
    inFlight.current = from
    setSending(from)
    try {
      const reply = await api<{ passes: PassInfo[]; known?: boolean }>(url, {
        method: "POST",
        body: { eventId: event.id, ...body },
      })
      // They pressed Back while it was sending, and the phone may be in someone
      // else's hands by now. Say whose it was; don't show it as theirs.
      if (current.current !== from) {
        toast.success(`Naka-check in na si ${who}.`)
        return true
      }
      finish({ at: "pass", passes: reply.passes, known: reply.known === true })
      if (reply.passes.some((pass) => !pass.already)) navigator.vibrate?.(30)
      return true
    } catch (failure) {
      if (current.current === from) throw failure
      toast.error(`Hindi na-check in si ${who}.`, { description: "Balikan at subukan ulit." })
      return false
    } finally {
      if (inFlight.current === from) inFlight.current = null
      setSending((now) => (now === from ? null : now))
    }
  }

  function startCard(typed: Typed) {
    keepDraftOnlyFor(event.id, typed)
    go({ at: "new", typed })
  }

  function startOver() {
    dropDraft(event.id)
    setCardNumber((number) => number + 1)
  }

  function found(person: KnownPerson) {
    if (person.state !== "attended") return go({ at: "confirm", person })
    finish({ at: "pass", passes: [passOf(person)], known: false })
  }

  function nextPerson() {
    dropDraft(event.id)
    setShared(true)
    go({ at: "find", companion: true })
  }

  function forgotten() {
    toast.success("Sige, nakalimutan na ng phone na 'to.")
    finish({ at: "find" })
    // So that coming Back to this page doesn't greet them by name again.
    router.refresh()
  }

  const busy = sending === step
  const isRemembered = (id: string) => remembered.some((person) => person.id === id)

  return (
    <PublicShell back={step === root ? undefined : <BackButton onClick={steps.back} disabled={busy} />} action={null}>
      {step.at === "pass" ? (
        <Arrived
          event={event}
          next={next}
          passes={step.passes}
          known={step.known}
          announce={moved}
          askToRemember={!leaderPhone && !shared && !step.passes.some((pass) => isRemembered(pass.memberId))}
          onNextPerson={nextPerson}
        />
      ) : (
        <div className="space-y-5">
          <div className="space-y-3.5">
            <EventStrip event={event} today={today} />
            {step.at === "find" && <LaceProgress step={1} of={3} label="sino ka?" />}
            {step.at === "confirm" && <LaceProgress step={2} of={3} label="ikaw ba 'to?" />}
            {step.at === "new" && (
              <LaceProgress step={step === root ? 1 : 2} of={step === root ? 2 : 3} label="tungkol sa'yo" />
            )}
            {step.at === "remembered" && <LaceProgress step={1} of={2} label="nandito na?" />}
          </div>

          {step.at === "remembered" && (
            <Remembered
              people={remembered}
              announce={moved}
              busy={busy}
              onSend={send}
              onSeePass={(id) => go({ at: "pass", passes: passes.filter((pass) => pass.memberId === id), known: false })}
              onSomeoneElse={() => go({ at: "find" })}
              onForgotten={forgotten}
            />
          )}

          {step.at === "find" && (
            <Step title={step.companion ? "Sino ang kasama mo?" : "Sino ka?"} announce={moved}>
              <FindMe
                eventId={event.id}
                initialQuery={step.query}
                onFound={found}
                onNew={startCard}
                newHint="First time mo dito? Walang account na kailangan, mga isang minuto lang."
              />
            </Step>
          )}

          {step.at === "confirm" && <Confirm person={step.person} busy={busy} onSend={send} onNotMe={steps.back} />}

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
  )
}

function Confirm({
  person,
  busy,
  onSend,
  onNotMe,
}: {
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
    <Step title="Ikaw ba 'to?">
      <p className="break-words rounded-2xl border-2 border-dashed border-foreground bg-card px-4 py-6 text-[2.75rem] font-black leading-[0.95] tracking-[-0.03em]">
        {person.firstName} {person.lastInitial}
      </p>
      <div className="mt-5 grid gap-3">
        <SendError failure={failure} />
        <Button size="xl" busy={busy} busyLabel="Sandali lang" onClick={submit}>
          Oo, nandito na ako
        </Button>
        <Button size="lg" variant="outline" disabled={busy} onClick={onNotMe}>
          Hindi ako &apos;to
        </Button>
      </div>
    </Step>
  )
}
