"use client"

import { useRef, useState } from "react"
import { NewPinField } from "@/components/public/me/new-pin-field"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newPinProblem } from "@/lib/pin"

/**
 * Swap the PIN. It asks for the old one even though the page is already open:
 * otherwise a friend holding the phone could lock its owner out.
 */
export function ChangePin({ memberId, onClose, onChanged }: { memberId: string; onClose: () => void; onChanged: (pin: string) => void }) {
  const [currentPin, setCurrentPin] = useState("")
  const [newPin, setNewPin] = useState("")
  const [problems, setProblems] = useState<{ current?: string; next?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const current = useRef<HTMLInputElement>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    const weak = newPinProblem(newPin)
    const found = { ...(!currentPin && { current: "I-type ang PIN mo ngayon." }), ...(weak && { next: weak }) }
    setProblems(found)
    if (found.current) current.current?.focus()
    if (found.current || found.next) return

    setBusy(true)
    try {
      await api("/api/attend/change-pin", { method: "POST", body: { memberId, currentPin, newPin } })
      onChanged(newPin)
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.status === 401) {
        setProblems({ current: failure.message })
        setCurrentPin("")
        current.current?.focus()
      } else if (failure instanceof ApiFailure && failure.body?.field === "newPin") setProblems({ next: failure.message })
      else setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="Palitan ang PIN" size="sm">
      <form onSubmit={submit} noValidate className="space-y-4 pt-1">
        <div aria-live="assertive">
          <Field label="PIN mo ngayon" error={problems.current}>
            <PinField ref={current} autoComplete="current-password" value={currentPin} onValueChange={setCurrentPin} />
          </Field>
        </div>
        <NewPinField label="Bagong PIN" value={newPin} onChange={setNewPin} error={problems.next} />
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy} busyLabel="Sine-save">
          Palitan ang PIN
        </Button>
      </form>
    </Sheet>
  )
}
