"use client"

import { useEffect, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newPinProblem } from "@/lib/pin"
import { toast } from "@/lib/toast"

export function ChangePinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { memberId } = useConsole()
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ field: "current" | "next" | null; message: string } | null>(null)

  useEffect(() => {
    if (!open) return
    setCurrent("")
    setNext("")
    setError(null)
  }, [open])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const problem = newPinProblem(next)
    if (problem) return setError({ field: "next", message: problem })
    setBusy(true)
    setError(null)
    try {
      await api("/api/attend/change-pin", { method: "POST", body: { memberId, currentPin: current, newPin: next } })
      toast.success("PIN changed", { description: "Your other phones will ask for the new one." })
      onClose()
    } catch (failure) {
      const status = failure instanceof ApiFailure ? failure.status : 0
      setError({ field: status === 401 ? "current" : status === 400 ? "next" : null, message: messageOf(failure) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Change my PIN"
      description="Use this PIN to sign in here, and to open your own profile."
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Current PIN" error={error?.field === "current" ? error.message : null}>
          <PinField value={current} onValueChange={setCurrent} autoComplete="current-password" autoFocus />
        </Field>
        <Field label="New PIN" hint="4 to 8 digits. Six is safer for a leader." error={error?.field === "next" ? error.message : null}>
          <PinField value={next} onValueChange={setNext} autoComplete="new-password" />
        </Field>
        <FormError>{error && !error.field ? error.message : null}</FormError>
        <Button type="submit" className="w-full" busy={busy} busyLabel="Saving" disabled={current.length < 4 || next.length < 4}>
          Change PIN
        </Button>
      </form>
    </Sheet>
  )
}
