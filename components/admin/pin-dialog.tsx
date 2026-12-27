"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { ChangePinSheet } from "@/components/admin/change-pin-sheet"
import { CodeBox } from "@/components/admin/login/code-box"
import { useMyCode } from "@/components/admin/login/use-my-code"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, messageOf } from "@/lib/api-client"

const BESIDE_THE_SCREEN = "The big screen is open on this device, so everything else asks who you are."

/**
 * "Your PIN first." Opens personal details for the next twelve hours. A code
 * sent to their own email does the same, for someone who forgot their PIN or
 * never chose one.
 */
export function PinDialog({ why, onDone, onCancel }: { /** Null when nobody is asked. */ why: "screen" | "details" | null; onDone: () => void; onCancel: () => void }) {
  const { proof } = useConsole()
  const open = why !== null
  const code = useMyCode(open)
  /** They have a code to type, and would rather type their PIN. */
  const [usePin, setUsePin] = useState(false)
  /** They've just proved themselves without a PIN. With one they wouldn't need an email each time, and there are only so many of those. */
  const [mayChoose, setMayChoose] = useState(false)
  useEffect(() => {
    if (open) setUsePin(false)
    setMayChoose(false)
  }, [open])

  if (mayChoose) return <ChangePinSheet open={open} onClose={onDone} />
  if (code.sent && !usePin) {
    return (
      <Sheet open={open} onClose={onCancel} title="Check your email" size="sm">
        <CodeBox
          sent={code.sent}
          label="Open"
          busyLabel="Checking"
          onSend={code.send}
          onCheck={async (typed) => {
            await code.check(typed)
            if (proof.hasPin) onDone()
            else setMayChoose(true)
          }}
        >
          {proof.hasPin && (
            <Button variant="outline" size="sm" onClick={() => setUsePin(true)}>
              My PIN instead
            </Button>
          )}
        </CodeBox>
      </Sheet>
    )
  }

  if (!proof.hasPin && proof.codes) {
    return (
      <Sheet
        open={open}
        onClose={onCancel}
        title="First, a code"
        description={why === "screen" ? `${BESIDE_THE_SCREEN} We'll email you a code to be sure it's you.` : "This opens people's personal details, so we'll email you a code to be sure it's you. You won't be asked again for 12 hours."}
        size="sm"
      >
        <div className="space-y-4">
          <FormError>{code.error}</FormError>
          <Button className="w-full" autoFocus busy={code.sending} busyLabel="Sending" onClick={code.ask}>
            Email me a code
          </Button>
        </div>
      </Sheet>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title="Your PIN first"
      description={why === "screen" ? BESIDE_THE_SCREEN : "This opens people's personal details, so type your PIN. You won't be asked again for 12 hours."}
      size="sm"
    >
      <TypePin onDone={onDone} />
      {proof.codes && (
        <div className="mt-3 space-y-3">
          <FormError>{code.error}</FormError>
          <Button
            variant="outline"
            className="w-full"
            busy={code.sending}
            busyLabel="Sending"
            onClick={() => (code.sent ? setUsePin(false) : void code.ask())}
          >
            {code.sent ? "Type the code instead" : "Forgot it? Email me a code"}
          </Button>
        </div>
      )}
      <NotYou />
    </Sheet>
  )
}

/** On a laptop that somebody else signed in on. Their own PIN wouldn't open it, and every try would count. */
function NotYou() {
  const { email } = useConsole()
  const [leaving, setLeaving] = useState(false)
  async function leave() {
    setLeaving(true)
    await api("/api/admin/logout", { method: "POST" }).catch(() => {})
    window.location.assign("/admin/login")
  }
  return (
    <p className="mt-4 border-t-2 border-muted pt-2 text-[0.9375rem] text-muted-foreground">
      {/* Enough for whoever it is to know. This can be up in front of everybody. */}
      Signed in as {email.slice(0, 2)}…@{email.split("@")[1]}.{" "}
      <Button variant="link" size="sm" className="px-0" busy={leaving} busyLabel="Signing out" onClick={() => void leave()}>
        Not you? Sign out
      </Button>
    </p>
  )
}

function TypePin({ onDone }: { onDone: () => void }) {
  const [pin, setPin] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLInputElement>(null)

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
    <form onSubmit={submit} className="space-y-4">
      <Field label="Your PIN">
        <PinField ref={box} value={pin} onValueChange={setPin} autoComplete="current-password" autoFocus />
      </Field>
      <FormError>{error}</FormError>
      <Button type="submit" className="w-full" busy={busy} busyLabel="Checking" disabled={pin.length < 4}>
        Open
      </Button>
    </form>
  )
}
