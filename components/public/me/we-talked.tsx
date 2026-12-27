"use client"

import { useEffect, useRef, useState } from "react"
import { PinAgain, wantsPin } from "@/components/public/me/pin-again"
import type { Profile } from "@/components/public/me/profile"
import { TalkedWhenSheet } from "@/components/public/me/talked-when"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/ui/field"
import { api, messageOf } from "@/lib/api-client"
import type { MyCircle, MyDisciple } from "@/lib/api-types"
import { whenWas } from "@/lib/event-texts"
import { dayNow } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

/** What goes on with somebody's talks. It's kept while the page is open: they can close the sheet and come back to it. */
export interface TalksOnTheWay {
  /** What was sent for each day and got no answer. A second try for that day is the same talk. */
  tried: Map<string, { id: string; at: number; /** Until it's through, or known not to be. */ onItsWay?: Promise<unknown> }>
  /** One is being taken back. Whatever is saved before that is through would go with it. */
  leaving?: Promise<void>
}

/** "We talked", for whoever disciples someone. It stays open until it's saved, so nobody has to wonder, or taps twice. */
export function WeTalked({
  disciple,
  memberId,
  pin,
  today,
  onTheWay,
  onClose,
  onPin,
  onSaved,
  onRemove,
}: {
  disciple: MyDisciple
  memberId: string
  pin: string
  today: string
  onTheWay: TalksOnTheWay
  onClose: () => void
  /** They typed the new one, after it was changed somewhere else. */
  onPin: (pin: string, profile: Profile) => void
  /** `when` it was, in words. `wasThere` when it was on file already, from this morning or from another phone. */
  onSaved: (talk: { id: string; when: string; wasThere: boolean }, circle: MyCircle) => void
  /** The last one never happened. */
  onRemove: (talk: { id: string; day: string }) => void
}) {
  const [saving, setSaving] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** What to save once they've typed their new PIN. */
  const [pinChanged, setPinChanged] = useState<{ day?: string } | null>(null)
  const { name, talked } = disciple
  /** They can close it while it's still saving. */
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])

  async function save(chosen: string | undefined, withPin = pin) {
    if (saving) return
    const now = chosen === undefined
    const day = chosen ?? today
    setSaving(day)
    setError(null)
    await onTheWay.leaving
    const id = onTheWay.tried.get(day)?.id ?? newId()
    const sending = api<{ id: string; day: string; circle: MyCircle }>("/api/attend/talked", {
      method: "POST",
      body: { memberId, pin: withPin, id, personId: disciple.memberId, day: chosen, now },
    })
    const one = { id, at: Date.now(), onItsWay: sending.catch(() => {}) }
    onTheWay.tried.set(day, one)
    try {
      const talk = await sending
      // They've said another day since, and that one is on file.
      if (onTheWay.tried.get(day) !== one) return
      onTheWay.tried.delete(day)
      onSaved({ id: talk.id, when: now ? "today" : whenWas(talk.day, dayNow(today)), wasThere: talk.id !== id }, talk.circle)
    } catch (failure) {
      if (onTheWay.tried.get(day) !== one) return
      if (!here.current) toast.error(`Your talk with ${name} wasn't saved`, { description: messageOf(failure) })
      else if (wantsPin(failure)) setPinChanged({ day: chosen })
      else setError(`Not saved. ${messageOf(failure)}`)
    } finally {
      setSaving(null)
    }
  }

  if (pinChanged) {
    return (
      <PinAgain
        memberId={memberId}
        onClose={() => setPinChanged(null)}
        onOpen={(newPin, profile) => {
          onPin(newPin, profile)
          setPinChanged(null)
          void save(pinChanged.day, newPin)
        }}
      />
    )
  }
  return (
    <TalkedWhenSheet name={name} today={today} saving={saving} onDay={(day) => void save(day)} onClose={onClose}>
      <FormError>{error}</FormError>
      {talked && (
        <p className="mt-4 flex flex-wrap items-center justify-between gap-x-4 border-t-2 border-muted pt-2.5 text-[0.9375rem]">
          <span>
            You talked <strong className="font-extrabold">{whenWas(talked.day, today)}</strong>.
          </span>
          <Button variant="link" size="sm" className="px-0" disabled={saving !== null} onClick={() => onRemove(talked)}>
            This didn&apos;t happen, remove it
          </Button>
        </p>
      )}
    </TalkedWhenSheet>
  )
}
