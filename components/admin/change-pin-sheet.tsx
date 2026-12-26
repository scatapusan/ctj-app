"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newPinProblem } from "@/lib/pin"
import { toast } from "@/lib/toast"

type Box = "current" | "next"

export function ChangePinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { memberId } = useConsole()
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ box: Box; message: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const currentBox = useRef<HTMLInputElement>(null)
  const nextBox = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setCurrent("")
    setNext("")
    setProblem(null)
    setError(null)
  }, [open])

  const typing = (set: (pin: string) => void) => (pin: string) => {
    set(pin)
    setProblem(null)
  }

  /** Say what's wrong, with the cursor in the box it's about, ready to type over. */
  function pointAt(box: Box, message: string) {
    setProblem({ box, message })
    // Gone, if they closed the sheet while it was saving.
    const input = (box === "current" ? currentBox : nextBox).current
    input?.focus()
    input?.select()
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setProblem(null)
    setError(null)
    const weak = newPinProblem(next)
    if (weak) return pointAt("next", weak)
    setBusy(true)
    try {
      await api("/api/attend/change-pin", { method: "POST", body: { memberId, currentPin: current, newPin: next } })
      toast.success("PIN changed", { description: "Your other phones will ask for the new one." })
      onClose()
    } catch (failure) {
      const { status, offline } = failure instanceof ApiFailure ? failure : { status: 0, offline: false }
      if (status === 401) pointAt("current", messageOf(failure))
      else if (status === 400) pointAt("next", messageOf(failure))
      else if (offline) setError("No answer, so your PIN may or may not have changed. Try again. If your old PIN isn't accepted, the new one is saved.")
      else setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  const problemWith = (box: Box) => (problem?.box === box ? problem.message : null)
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Change my PIN"
      description="Use this PIN to sign in here, and to open your own profile."
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        {/* What comes up under a box is read out, even when the cursor was in it already. */}
        <div aria-live="assertive" className="space-y-4">
          <Field label="Current PIN" error={problemWith("current")}>
            <PinField ref={currentBox} value={current} onValueChange={typing(setCurrent)} autoComplete="current-password" autoFocus />
          </Field>
          <Field label="New PIN" hint="4 to 8 digits. Six is safer for a leader." error={problemWith("next")}>
            <PinField ref={nextBox} value={next} onValueChange={typing(setNext)} autoComplete="new-password" />
          </Field>
        </div>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" busy={busy} busyLabel="Saving" disabled={current.length < 4 || next.length < 4}>
          Change PIN
        </Button>
      </form>
    </Sheet>
  )
}
