"use client"

import { useState } from "react"
import type { SendCheckIn } from "@/components/public/check-in/check-in"
import { SendError } from "@/components/public/check-in/send-error"
import { useReady } from "@/components/public/check-in/use-ready"
import { Step } from "@/components/public/step"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { api, messageOf } from "@/lib/api-client"
import type { KnownPerson } from "@/lib/api-types"
import { clockTime } from "@/lib/manila"
import { toast } from "@/lib/toast"

/** The people this phone knows. Asks; never checks anyone in by itself. */
export function Remembered({
  people,
  announce,
  busy,
  onSend,
  onSeePass,
  onSomeoneElse,
  onForgotten,
}: {
  people: KnownPerson[]
  announce: boolean
  busy: boolean
  onSend: SendCheckIn
  onSeePass: (memberId: string) => void
  onSomeoneElse: () => void
  onForgotten: () => void
}) {
  const ready = useReady()
  const alone = people.length === 1 ? people[0] : null
  const [chosen, setChosen] = useState<string[]>(alone ? [alone.id] : [])
  const [failure, setFailure] = useState<unknown>(null)
  const [forgetting, setForgetting] = useState(false)
  const names = people.filter((person) => chosen.includes(person.id)).map((person) => person.firstName)

  async function submit() {
    setFailure(null)
    try {
      await onSend("/api/attend/check-in", { memberIds: chosen }, names.join(" at "))
    } catch (error) {
      setFailure(error)
    }
  }

  async function forget() {
    if (forgetting) return
    setForgetting(true)
    try {
      await api(`/api/attend/remember${alone ? `?memberId=${alone.id}` : ""}`, { method: "DELETE" })
      onForgotten()
    } catch (error) {
      toast.error(messageOf(error))
      setForgetting(false)
    }
  }

  return (
    <Step
      title={alone ? `Kumusta, ${alone.firstName}!` : "Sino ang nandito?"}
      intro={alone ? "Nandito ka na ba?" : "I-tap ang lahat ng kasama mo ngayon."}
      announce={announce}
    >
      {!alone && (
        <ul className="mb-5 space-y-2.5">
          {people.map((person) => (
            <li key={person.id}>
              {person.state === "attended" ? (
                <button
                  type="button"
                  onClick={() => onSeePass(person.id)}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border-2 border-foreground bg-leaf px-3.5 py-2 text-left"
                >
                  <span className="min-w-0">
                    <span className="block break-words text-lg font-extrabold leading-tight">
                      {person.firstName} {person.lastInitial}
                    </span>
                    <span className="block text-sm font-bold">
                      Nandito na{person.attendedAt && `, ${clockTime(person.attendedAt)}`}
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
                  <span className="break-words text-lg font-extrabold leading-tight">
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
        <Button size="xl" className="whitespace-normal" busy={busy} busyLabel="Sandali lang" disabled={!ready || chosen.length === 0} onClick={submit}>
          {alone
            ? "Oo, nandito na ako"
            : names.length === 0
              ? "Pumili muna"
              : names.length === 1
                ? `Nandito na si ${names[0]}`
                : `Nandito na kaming ${names.length}`}
        </Button>
        <Button size="lg" variant="outline" className="whitespace-normal" disabled={busy || !ready} onClick={onSomeoneElse}>
          {alone ? `Hindi ako si ${alone.firstName}` : "Wala ako sa list"}
        </Button>
        <Button variant="ghost" className="justify-self-start px-0 text-[15px] text-muted-foreground underline underline-offset-4" disabled={busy} busy={forgetting} onClick={forget}>
          Kalimutan {alone ? "ako" : "kami"} sa phone na &apos;to
        </Button>
      </div>
    </Step>
  )
}
