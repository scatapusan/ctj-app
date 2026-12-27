"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { waitingWords, type Waiting } from "@/components/admin/door/on-this-phone"
import { RecapView } from "@/components/admin/recap-view"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { fieldClass } from "@/components/ui/input"
import { LoadError } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading } from "@/components/ui/skeleton"
import { messageOf } from "@/lib/api-client"
import type { ConsoleEvent, Recap } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

export type ClosingView = "count" | "recap"

/** A couple either way is someone in the washroom, not a wrong list. */
const A_COUPLE = 2

const people = (n: number) => (n === 1 ? "1 person" : `${n} people`)

function Step({ label, sign, onClick }: { label: string; sign: "plus" | "minus"; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="grid size-16 shrink-0 touch-manipulation place-items-center rounded-full border-2 border-foreground bg-card hover:bg-secondary active:bg-secondary"
    >
      <svg viewBox="0 0 16 16" className="size-6" aria-hidden="true">
        <path d={sign === "plus" ? "M8 3v10M3 8h10" : "M3 8h10"} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </button>
  )
}

/** Count the room, compare it with the list, then see how it went. */
export function ClosingSheet({
  event,
  here,
  waiting,
  canSave,
  startOn,
  onEvent,
  onBackToList,
  onClose,
}: {
  event: ConsoleEvent
  /** How many names are on the list right now. */
  here: number
  /** Taps for this event that are still only on this phone. */
  waiting: Waiting
  canSave: boolean
  startOn: ClosingView
  onEvent: (event: ConsoleEvent) => void
  onBackToList: () => void
  onClose: () => void
}) {
  const [view, setView] = useState(startOn)
  return view === "count" ? (
    <CountTheRoom
      event={event}
      here={here}
      waiting={waiting}
      canSave={canSave}
      onCounted={(closed) => {
        if (closed) onEvent(closed)
        setView("recap")
      }}
      onBackToList={onBackToList}
      onClose={onClose}
    />
  ) : (
    <HowItWent
      event={event}
      waiting={waiting}
      onEvent={onEvent}
      onRecount={canSave ? () => setView("count") : undefined}
      onClose={onClose}
    />
  )
}

function CountTheRoom({
  event,
  here,
  waiting,
  canSave,
  onCounted,
  onBackToList,
  onClose,
}: {
  event: ConsoleEvent
  here: number
  waiting: Waiting
  canSave: boolean
  /** With the event as it now stands, if the number was kept. */
  onCounted: (closed?: ConsoleEvent) => void
  onBackToList: () => void
  onClose: () => void
}) {
  const { call } = useConsole()
  const [typed, setTyped] = useState(event.headcount === null ? "" : String(event.headcount))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const over = event.phase === "past"
  const count = typed === "" ? null : Number(typed)
  const gap = count === null ? 0 : count - here

  // From nothing, the buttons start at the list: most evenings it's close.
  const step = (by: number) => {
    setError(null)
    setTyped(String(count === null ? here : Math.min(5000, Math.max(0, count + by))))
  }

  async function close() {
    if (!canSave) return onCounted()
    if (count === null) return setError("Count the room first, then type the number.")
    setSaving(true)
    setError(null)
    try {
      const { saved } = await call<{ saved: boolean }>(`/api/admin/events/${event.id}/door`, { method: "POST", body: { headcount: count } })
      onCounted(saved ? { ...event, headcount: count, doorClosedAt: new Date().toISOString(), doorClosedBy: "you" } : undefined)
    } catch (failure) {
      setError(messageOf(failure))
      setSaving(false)
    }
  }

  const done = !canSave ? "See how it went" : event.doorClosedAt ? "Save the number" : "Close the door"
  // Theirs is what this one replaces, so say it's there.
  const counted = event.headcount !== null && ` ${event.doorClosedBy === "you" ? "You" : (event.doorClosedBy ?? "A leader")} counted ${event.headcount}.`
  return (
    <Sheet
      open
      onClose={onClose}
      title={over ? "How many people were in the room?" : "How many people are in the room?"}
      description={
        <>
          Count everyone, leaders too. {here === 1 ? "1 is" : `${here} are`} on the list.{counted}
        </>
      }
      footer={
        Math.abs(gap) <= A_COUPLE ? (
          <Button size="lg" className="w-full" busy={saving} busyLabel="Saving" onClick={close}>
            {done}
          </Button>
        ) : (
          <div className="grid grid-cols-two gap-3">
            <Button variant="outline" size="lg" className="px-3" busy={saving} busyLabel="Saving" onClick={close}>
              {canSave ? "Close anyway" : "Carry on"}
            </Button>
            <Button size="lg" className="px-3" onClick={onBackToList}>
              {gap > 0 ? "Find them" : "Check the list"}
            </Button>
          </div>
        )
      }
    >
      <form
        onSubmit={(submit) => {
          submit.preventDefault()
          if (Math.abs(gap) <= A_COUPLE && !saving) void close()
        }}
      >
        <div className="flex items-center gap-3 pt-2">
          <Step label="One less" sign="minus" onClick={() => step(-1)} />
          <input
            aria-label="People in the room"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            value={typed}
            onChange={(change) => {
              setError(null)
              setTyped(change.target.value.replace(/\D/g, "").slice(0, 4))
            }}
            className={cn(fieldClass, "h-24 min-w-0 flex-1 px-1 text-center text-[min(3.5rem,72px)] font-black tabular-nums tracking-[-0.03em]")}
          />
          <Step label="One more" sign="plus" onClick={() => step(1)} />
        </div>
        <p aria-live="polite" className="mt-4 min-h-12 text-[1.0625rem] font-bold leading-snug">
          {count !== null &&
            (gap === 0
              ? "Same as the list. Good to go."
              : Math.abs(gap) <= A_COUPLE
                ? `${gap > 0 ? `${gap} more` : `${-gap} fewer`} than the list. Close enough.`
                : gap > 0
                  ? `${people(gap)} aren't on the list yet.`
                  : `The list has ${-gap} more than the room. Was someone tapped in by mistake?`)}
        </p>
      </form>
      <FormError>{error}</FormError>
      {waitingWords(waiting) && (
        <p className="mt-3 rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-semibold">
          {waitingWords(waiting)} still waiting on this phone. Keep the app open until there&apos;s signal.
        </p>
      )}
      {!canSave && (
        <p className="mt-3 rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-semibold">
          The number can&apos;t be kept until an admin has run the database update. You can still see how it went.
        </p>
      )}
    </Sheet>
  )
}

function HowItWent({
  event,
  waiting,
  onEvent,
  onRecount,
  onClose,
}: {
  event: ConsoleEvent
  waiting: Waiting
  onEvent: (event: ConsoleEvent) => void
  onRecount?: () => void
  onClose: () => void
}) {
  const { call } = useConsole()
  const { data: recap, error, reload } = useLeaderData<Recap>(`/api/admin/events/${event.id}/recap`)
  const [opening, setOpening] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const top = useRef<HTMLDivElement>(null)

  // The number field has gone, so start reading from here.
  useEffect(() => top.current?.focus(), [])

  // The page behind learns who closed the door, and when, from the same reply.
  useEffect(() => {
    if (recap) onEvent(recap.event)
  }, [recap, onEvent])

  async function reopen() {
    setOpening(true)
    setProblem(null)
    try {
      await call(`/api/admin/events/${event.id}/door`, { method: "DELETE" })
      onEvent({ ...event, headcount: null, doorClosedAt: null, doorClosedBy: null, complete: false })
      onClose()
    } catch (failure) {
      setProblem(messageOf(failure))
      setOpening(false)
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="How it went"
      size="lg"
      footer={
        <Button size="lg" className="w-full" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div ref={top} tabIndex={-1} className="outline-none">
        {waitingWords(waiting) && (
          <p className="mb-4 rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-semibold">
            {waitingWords(waiting)} still waiting for signal, and not counted here yet.
          </p>
        )}
        {recap ? (
          <RecapView recap={recap} today={manilaDay()} />
        ) : error ? (
          <LoadError message={error} onRetry={() => void reload()} />
        ) : (
          <Loading label="Loading the recap" rows={3} />
        )}
      </div>
      {onRecount && event.doorClosedAt && (
        <div className="mt-7 border-t-2 border-muted pt-5">
          <p className="text-[0.9375rem] text-muted-foreground">Someone came late? Reopening clears the count.</p>
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Button variant="outline" size="sm" onClick={onRecount}>
              Change the count
            </Button>
            <Button variant="outline" size="sm" busy={opening} busyLabel="Reopening" onClick={reopen}>
              Reopen the door
            </Button>
          </div>
          {problem && <div className="mt-3"><FormError>{problem}</FormError></div>}
        </div>
      )}
    </Sheet>
  )
}
