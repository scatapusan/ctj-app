"use client"

import { useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PinField } from "@/components/ui/pin-field"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { isPinShape } from "@/lib/pin"

/** Signing in with an email and a PIN. */
export function PinForm({
  email: known,
  focus,
  onDone,
}: {
  email: string
  /** They've just tapped their way here, so start in the first empty box. */
  focus: boolean
  onDone: () => void
}) {
  const email = useRef<HTMLInputElement>(null)
  const pinField = useRef<HTMLInputElement>(null)
  const [pin, setPin] = useState("")
  const [busy, setBusy] = useState(false)
  const [missing, setMissing] = useState<{ email?: string; pin?: string }>({})
  const [error, setError] = useState<string | null>(null)

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    // Read from the page, not from state: a phone's password manager can fill
    // both boxes in without React hearing about it.
    const typedEmail = email.current!.value.trim()
    const typedPin = pinField.current!.value
    setPin(typedPin)
    setError(null)

    const problems = {
      email: typedEmail ? undefined : "Type your email.",
      pin: isPinShape(typedPin) ? undefined : "Your PIN is 4 to 8 digits.",
    }
    setMissing(problems)
    if (problems.email || problems.pin) {
      ;(problems.email ? email : pinField).current!.focus()
      return
    }

    setBusy(true)
    try {
      await api("/api/admin/login", { method: "POST", body: { email: typedEmail, pin: typedPin } })
      onDone()
    } catch (failure) {
      setError(messageOf(failure))
      setBusy(false)
      if (failure instanceof ApiFailure && failure.status === 401) pinField.current!.select()
    }
  }

  return (
    // "post" matters only if someone taps before the page is ready: the browser
    // would otherwise put the PIN in the address bar.
    <form method="post" onSubmit={signIn} noValidate className="space-y-5">
      <Field label="Email" error={missing.email}>
        <Input
          ref={email}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={known}
          autoFocus={focus && !known}
        />
      </Field>
      <Field label="PIN" error={missing.pin}>
        <PinField
          ref={pinField}
          name="pin"
          value={pin}
          onValueChange={setPin}
          autoComplete="current-password"
          autoFocus={focus && known !== ""}
        />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Signing in">
        Sign in
      </Button>
    </form>
  )
}
