"use client"

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, messageOf } from "@/lib/api-client"

/** "Your PIN first." Opens personal details for the next twelve hours. */
export function PinDialog({ open, onDone, onCancel }: { open: boolean; onDone: () => void; onCancel: () => void }) {
  const [pin, setPin] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (open) {
      setPin("")
      setError(null)
    }
  }, [open])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await api("/api/admin/confirm-pin", { method: "POST", body: { pin } })
      onDone()
    } catch (failure) {
      setError(messageOf(failure))
      setPin("")
      box.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title="Your PIN first"
      description="This opens people's personal details, so type your PIN. You won't be asked again for 12 hours."
      size="sm"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Your PIN">
          <PinField ref={box} value={pin} onValueChange={setPin} autoComplete="current-password" autoFocus />
        </Field>
        <FormError>{error}</FormError>
        <Button type="submit" className="w-full" busy={busy} busyLabel="Checking" disabled={pin.length < 4}>
          Open
        </Button>
      </form>
    </Sheet>
  )
}
