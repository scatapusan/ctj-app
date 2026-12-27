"use client"

import { useState } from "react"
import type { SendCheckIn } from "@/components/public/check-in/check-in"
import { CantMakeIt } from "@/components/public/check-in/cant-make-it"
import { Forget } from "@/components/public/check-in/forget"
import { SendError } from "@/components/public/check-in/send-error"
import { TimeToRead } from "@/components/public/check-in/time-to-read"
import { useReady } from "@/components/public/check-in/use-ready"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import type { KnownPerson } from "@/lib/api-types"
import { clockTime } from "@/lib/manila"

/** Says who is about to be checked in, so nobody taps for more people than they meant to. */
function whoIsHere(names: string[], alone: boolean): string {
  if (alone) return "Yes, I'm here"
  if (names.length === 0) return "Pick someone first"
  if (names.length === 1) return `${names[0]} is here`
  return names.length === 2 ? "Both of us are here" : `All ${names.length} of us are here`
}

/** The people this phone knows. Asks; never checks anyone in by itself. */
export function Remembered({
  eventId,
  people,
  announce,
  busy,
  onSend,
  onSeePass,
  onSomeoneElse,
  onForgotten,
}: {
  eventId: string
  people: KnownPerson[]
  announce: boolean
  busy: boolean
  onSend: SendCheckIn
  onSeePass: (memberId: string) => void
  onSomeoneElse: () => void
  onForgotten: (ids: string[]) => void
}) {
  const ready = useReady()
  const alone = people.length === 1 ? people[0] : null
  const [chosen, setChosen] = useState<string[]>(alone ? [alone.id] : [])
  const [failure, setFailure] = useState<unknown>(null)
  const names = people.filter((person) => chosen.includes(person.id)).map((person) => person.firstName)

  async function submit() {
    setFailure(null)
    try {
      await onSend("/api/attend/check-in", { memberIds: chosen }, new Intl.ListFormat("en").format(names))
    } catch (error) {
      setFailure(error)
    }
  }

  return (
    <Step
      title={alone ? `Hi, ${alone.firstName}!` : "Who's here?"}
      intro={alone ? "Are you here?" : "Tap everyone who's with you today."}
      announce={announce}
    >
      <TimeToRead>
        {!alone && (
          <ul className="mb-5 space-y-2.5">
            {people.map((person) => (
              <li key={person.id}>
                {person.state === "attended" ? (
                  <button
                    type="button"
                    onClick={() => onSeePass(person.id)}
                    className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-edge bg-leaf px-3.5 py-2 text-left"
                  >
                    <span className="min-w-0">
                      <span className="block break-words text-lg font-extrabold leading-tight">
                        {person.firstName} {person.lastInitial}
                      </span>
                      <span className="block text-sm font-bold">
                        Here{person.attendedAt && ` since ${clockTime(person.attendedAt)}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-bold underline underline-offset-4">Pass</span>
                  </button>
                ) : (
                  <CheckRow
                    checked={chosen.includes(person.id)}
                    disabled={busy}
                    onCheckedChange={(on) =>
                      setChosen((ids) => (on ? [...ids, person.id] : ids.filter((id) => id !== person.id)))
                    }
                  >
                    <span className="text-lg font-extrabold leading-tight [overflow-wrap:anywhere]">
                      {person.firstName} {person.lastInitial}
                    </span>
                  </CheckRow>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="grid gap-3">
          <SendError failure={failure} />
          <Button size="xl" className="whitespace-normal [overflow-wrap:anywhere]" busy={busy} busyLabel="One moment" disabled={!ready || chosen.length === 0} onClick={submit}>
            {whoIsHere(names, alone !== null)}
          </Button>
          <Button size="lg" variant="outline" className="whitespace-normal [overflow-wrap:anywhere]" disabled={busy || !ready} onClick={onSomeoneElse}>
            {alone ? `I'm not ${alone.firstName}` : "I'm someone else"}
          </Button>
          {people.map((person) => (
            <CantMakeIt key={person.id} eventId={eventId} person={person} named={!alone} />
          ))}
          <Forget ids={people.map((person) => person.id)} disabled={busy || !ready} onForgotten={onForgotten} />
        </div>
      </TimeToRead>
    </Step>
  )
}
