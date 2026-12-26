"use client"

import { useRef, useState } from "react"
import { NewPinField } from "@/components/public/me/new-pin-field"
import { openProfile } from "@/components/public/me/profile"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newPinProblem } from "@/lib/pin"

interface Problems {
  current?: string
  next?: string
}

/**
 * Swap the PIN. It asks for the old one even though the page is already open:
 * otherwise a friend holding the phone could lock its owner out.
 */
export function ChangePin({ memberId, onClose, onChanged }: { memberId: string; onClose: () => void; onChanged: (pin: string) => void }) {
  const [currentPin, setCurrentPin] = useState("")
  const [newPin, setNewPin] = useState("")
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const current = useRef<HTMLInputElement>(null)
  const next = useRef<HTMLInputElement>(null)
  /** The last try got no answer, so it may have been saved all the same. */
  const unanswered = useRef(false)

  /** Say what's wrong, with the cursor in the box it's about. */
  function show(found: Problems) {
    setProblems(found)
    const box = found.current ? current : next
    box.current?.focus()
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    const weak = newPinProblem(newPin)
    const found = { ...(!currentPin && { current: "Type your current PIN." }), ...(weak && { next: weak }) }
    if (found.current || found.next) return show(found)
    setProblems({})

    setBusy(true)
    try {
      await api("/api/attend/change-pin", { method: "POST", body: { memberId, currentPin, newPin } })
      onChanged(newPin)
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.status === 401) {
        const changedAlready = unanswered.current && (await openProfile(memberId, newPin).catch(() => null))
        if (changedAlready) return onChanged(newPin)
        setCurrentPin("")
        show({ current: failure.message })
      } else if (failure instanceof ApiFailure && failure.body?.field === "newPin") show({ next: failure.message })
      else {
        unanswered.current = failure instanceof ApiFailure && failure.offline
        setError(messageOf(failure))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="Change PIN" size="sm">
      <form onSubmit={submit} noValidate className="space-y-4 pt-1">
        <div aria-live="assertive">
          <Field label="Current PIN" error={problems.current}>
            <PinField
              ref={current}
              autoComplete="current-password"
              value={currentPin}
              onValueChange={(pin) => {
                setCurrentPin(pin)
                setProblems((now) => ({ ...now, current: undefined }))
              }}
            />
          </Field>
        </div>
        <NewPinField
          ref={next}
          label="New PIN"
          value={newPin}
          onChange={(pin) => {
            setNewPin(pin)
            setProblems((now) => ({ ...now, next: undefined }))
          }}
          error={problems.next}
        />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy} busyLabel="Saving">
          Change PIN
        </Button>
      </form>
    </Sheet>
  )
}
