"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { CodeBox } from "@/components/admin/login/code-box"
import { useMyCode } from "@/components/admin/login/use-my-code"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { PinField } from "@/components/ui/pin-field"
import { Sheet } from "@/components/ui/sheet"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newPinProblem } from "@/lib/pin"
import { toast } from "@/lib/toast"

/**
 * A new PIN for whoever is signed in. It takes the old one, or a code from their
 * email for someone who forgot it or never had one. Right after coming in with a
 * code there's nothing left to prove, so it only asks for the new one.
 */
export function ChangePinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { proof, proved } = useConsole()
  const code = useMyCode(open)
  const [forgot, setForgot] = useState(false)
  useEffect(() => {
    if (open) setForgot(false)
  }, [open])

  if (proof.mayChoosePin) {
    return (
      <Sheet open={open} onClose={onClose} title={proof.hasPin ? "Choose a new PIN" : "Choose a PIN"} description={WHAT_FOR} size="sm">
        <NewPin
          onSaved={() => {
            proved({ hasPin: true })
            onClose()
          }}
          onTooLate={(why) => {
            proved({ mayChoosePin: false })
            setForgot(true)
            code.setError(why)
          }}
        />
      </Sheet>
    )
  }

  if (code.sent) {
    return (
      <Sheet open={open} onClose={onClose} title="Check your email" size="sm">
        <CodeBox sent={code.sent} label="Next" busyLabel="Checking" onSend={code.send} onCheck={code.check} />
      </Sheet>
    )
  }

  if (forgot || !proof.hasPin) {
    return (
      <Sheet
        open={open}
        onClose={onClose}
        title={proof.hasPin ? "Forgot your PIN?" : "Choose a PIN"}
        description={
          proof.codes ? "We'll email you a code first, to be sure it's you. Then you choose your PIN." : "Ask an admin to give you one. After that you can change it here."
        }
        size="sm"
      >
        {proof.codes && (
          <div className="space-y-4">
            <FormError>{code.error}</FormError>
            <Button className="w-full" autoFocus busy={code.sending} busyLabel="Sending" onClick={code.ask}>
              Email me a code
            </Button>
          </div>
        )}
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Change my PIN" description={WHAT_FOR} size="sm">
      <OldAndNew onSaved={onClose} />
      {proof.codes && (
        <Button variant="outline" className="mt-3 w-full" onClick={() => setForgot(true)}>
          I forgot my PIN
        </Button>
      )}
    </Sheet>
  )
}

const WHAT_FOR = "Use this PIN to sign in here, and to open your own profile."
const HINT = "4 to 8 digits. Six is safer for a leader."
const OTHER_PHONES = { description: "Your other phones will ask for the new one." }

function NewPin({ onSaved, onTooLate }: { onSaved: () => void; onTooLate: (why: string) => void }) {
  const { call } = useConsole()
  const [pin, setPin] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const box = useRef<HTMLInputElement>(null)

  function pointOut(message: string) {
    setProblem(message)
    box.current?.focus()
    box.current?.select()
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    const weak = newPinProblem(pin)
    if (weak) return pointOut(weak)
    setBusy(true)
    try {
      await call("/api/admin/new-pin", { method: "POST", body: { newPin: pin } })
      toast.success("PIN saved", OTHER_PHONES)
      onSaved()
    } catch (failure) {
      const { status, offline } = failure instanceof ApiFailure ? failure : { status: 0, offline: false }
      if (status === 401) onTooLate(messageOf(failure))
      else if (status === 400) pointOut(messageOf(failure))
      else if (offline) setError("No answer, so your PIN may or may not be saved. Try again.")
      else setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* What comes up under the box is read out, even when the cursor was in it already. */}
      <div aria-live="assertive">
        <Field label="New PIN" hint={HINT} error={problem}>
          <PinField
            ref={box}
            value={pin}
            onValueChange={(next) => {
              setPin(next)
              setProblem(null)
            }}
            autoComplete="new-password"
            autoFocus
          />
        </Field>
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" className="w-full" busy={busy} busyLabel="Saving" disabled={pin.length < 4}>
        Save PIN
      </Button>
    </form>
  )
}

type Box = "current" | "next"

function OldAndNew({ onSaved }: { onSaved: () => void }) {
  const { memberId } = useConsole()
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<{ box: Box; message: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const currentBox = useRef<HTMLInputElement>(null)
  const nextBox = useRef<HTMLInputElement>(null)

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
      toast.success("PIN changed", OTHER_PHONES)
      onSaved()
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
    <form onSubmit={submit} className="space-y-4">
      {/* What comes up under a box is read out, even when the cursor was in it already. */}
      <div aria-live="assertive" className="space-y-4">
        <Field label="Current PIN" error={problemWith("current")}>
          <PinField ref={currentBox} value={current} onValueChange={typing(setCurrent)} autoComplete="current-password" autoFocus />
        </Field>
        <Field label="New PIN" hint={HINT} error={problemWith("next")}>
          <PinField ref={nextBox} value={next} onValueChange={typing(setNext)} autoComplete="new-password" />
        </Field>
      </div>
      <FormError>{error}</FormError>
      <Button type="submit" className="w-full" busy={busy} busyLabel="Saving" disabled={current.length < 4 || next.length < 4}>
        Change PIN
      </Button>
    </form>
  )
}
