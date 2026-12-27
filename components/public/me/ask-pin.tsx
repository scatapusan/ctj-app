"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { NewPinField } from "@/components/public/me/new-pin-field"
import { openProfile, type Profile } from "@/components/public/me/profile"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { LoadError } from "@/components/ui/load-error"
import { PinField } from "@/components/ui/pin-field"
import { Skeleton } from "@/components/ui/skeleton"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { mobileKey } from "@/lib/mobile"
import { newPinProblem } from "@/lib/pin"

type Ask = "birthdate" | "mobile" | "guardianMobile"

interface PinStatus {
  needed: boolean
  asks: Ask[]
  askLeader: boolean
  /** A leader who came in with a code, on this phone. They can choose one themselves, in the console. */
  inConsole?: true
  /** Leaders can sign in with a code from their email. */
  codes?: true
}

type OnOpen = (pin: string, profile: Profile) => void

/**
 * Get past the PIN, whatever state it's in: type it, choose one for the first
 * time, or be sent to a leader. Shows nothing about the person until then.
 */
export function AskPin({
  memberId,
  mobile = "",
  onOpen,
}: {
  memberId: string
  /** The number they've just found themselves with, if that's how they did it. */
  mobile?: string
  onOpen: OnOpen
}) {
  const [status, setStatus] = useState<PinStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Said above the PIN box, when choosing one just turned into typing one. */
  const [note, setNote] = useState<string | null>(null)

  const check = useCallback(async () => {
    setError(null)
    try {
      setStatus(await api<PinStatus>("/api/attend/pin-setup", { method: "POST", body: { memberId, mobile } }))
    } catch (failure) {
      setError(messageOf(failure))
    }
  }, [memberId, mobile])
  useEffect(() => {
    void check()
  }, [check])

  if (error) return <LoadError message={error} onRetry={check} />
  if (!status) {
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">One moment</span>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-full" />
      </div>
    )
  }
  if (!status.needed) return <EnterPin memberId={memberId} note={note} onOpen={onOpen} onUnset={check} />
  if (status.inConsole) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4">
        <h2 className="title-md">Choose your PIN first</h2>
        <p className="mt-1 text-[0.9375rem]">
          You&apos;re signed in as a leader, so you can do that yourself. Open the leaders&apos; pages, tap More, then Choose a PIN. After
          that, come back here.
        </p>
        <Button asChild variant="outline" className="mt-3.5">
          <Link href="/admin" prefetch={false}>
            Open the leaders&apos; pages
          </Link>
        </Button>
      </div>
    )
  }
  if (status.askLeader) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4">
        <h2 className="title-md">You&apos;ll need a leader for this</h2>
        <p className="mt-1 text-[0.9375rem]">
          You don&apos;t have a PIN yet. Tell a leader, and an admin will set your first one, so we&apos;re sure it&apos;s you. Once you
          have it, come back here.
        </p>
        {/* Everyone gets to see it, so that it doesn't tell on anybody. */}
        {status.codes && (
          <p className="mt-2 text-[0.9375rem]">
            Are you a leader? Then you can do it yourself: sign in under{" "}
            <Link href="/admin" prefetch={false} className="link">
              Leaders
            </Link>{" "}
            with a code from your email, tap More, then Choose a PIN.
          </p>
        )}
      </div>
    )
  }
  return (
    <ChoosePin
      memberId={memberId}
      mobile={mobile}
      asks={status.asks}
      onOpen={onOpen}
      onHasPin={(why) => {
        setNote(why)
        setStatus({ needed: false, asks: [], askLeader: false })
      }}
    />
  )
}

function EnterPin({
  memberId,
  note,
  onOpen,
  onUnset,
}: {
  memberId: string
  note: string | null
  onOpen: OnOpen
  /** A leader cleared it a moment ago, so there's one to choose instead. */
  onUnset: () => void
}) {
  const [pin, setPin] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const here = useIsHere()

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    if (!pin) {
      setError("Type your PIN.")
      input.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      const profile = await openProfile(memberId, pin)
      if (here.current) onOpen(pin, profile)
    } catch (failure) {
      if (!here.current) return
      if (failure instanceof ApiFailure && failure.code === "PIN_NOT_SET") return onUnset()
      setError(messageOf(failure))
      // A wrong PIN is quicker to type again than to fix blind. A lost signal isn't their typing.
      if (failure instanceof ApiFailure && failure.status === 401) setPin("")
      input.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {note && <p className="rounded-xl bg-secondary px-4 py-3 text-[0.9375rem] font-bold">{note}</p>}
      <div aria-live="assertive">
        <Field label="Your PIN" error={error}>
          <PinField ref={input} autoComplete="current-password" enterKeyHint="go" autoFocus value={pin} onValueChange={setPin} />
        </Field>
      </div>
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Opening">
        Open
      </Button>
      <p className="text-[0.9375rem] text-muted-foreground">Forgot it? Tell a leader. An admin will give you a new one.</p>
    </form>
  )
}

function ChoosePin({
  memberId,
  mobile,
  asks,
  onOpen,
  onHasPin,
}: {
  memberId: string
  mobile: string
  asks: Ask[]
  onOpen: OnOpen
  onHasPin: (why: string) => void
}) {
  const [birthdate, setBirthdate] = useState("")
  const [last4, setLast4] = useState("")
  const [newPin, setNewPin] = useState("")
  const [problems, setProblems] = useState<{ birthdate?: string; last4?: string; newPin?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const here = useIsHere()
  /** Not asked for when they've only just typed that very number. */
  const asksNumber = asks.includes("mobile") || asks.includes("guardianMobile")

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus()
  }, [problems])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const found: typeof problems = {}
    if (!birthdate) found.birthdate = "Add your full birthday."
    if (asksNumber && last4.length !== 4) found.last4 = "Add the last 4 digits."
    const weak = newPinProblem(newPin)
    if (weak) found.newPin = weak
    setProblems(found)
    setError(null)
    if (Object.keys(found).length > 0) return

    setBusy(true)
    try {
      try {
        await api("/api/attend/pin-setup", {
          method: "POST",
          body: { memberId, newPin, birthdate, mobileLast4: asksNumber ? last4 : mobileKey(mobile)?.slice(-4) },
        })
      } catch (failure) {
        // "You already have a PIN" is most likely this same one: the first try
        // was saved and only the reply got lost. Trying it below will tell.
        if (!(failure instanceof ApiFailure && failure.status === 409)) throw failure
      }
      try {
        const profile = await openProfile(memberId, newPin)
        if (here.current) onOpen(newPin, profile)
      } catch (failure) {
        if (!here.current) return
        const saved = !(failure instanceof ApiFailure && failure.status === 401)
        onHasPin(saved ? "Your PIN is saved. Type it to open your page." : "You already have a PIN. Just type it.")
      }
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.body?.field === "newPin") setProblems({ newPin: failure.message })
      else setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-5">
      <div>
        <h2 className="title-lg">First, choose a PIN</h2>
        <p className="mt-1 text-muted-foreground">So only you and the leaders can see your details.</p>
      </div>
      <BirthdayField
        label="Your birthday"
        value={birthdate}
        error={problems.birthdate}
        hint="So we're sure it's you."
        onChange={(value) => setBirthdate(value)}
      />
      {asksNumber && (
        <Field
          label={asks.includes("mobile") ? "Last 4 digits of your cellphone number" : "Last 4 digits of your parent or guardian's number"}
          error={problems.last4}
          hint="The number you gave us before."
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            maxLength={4}
            className="w-28 text-center tabular-nums tracking-[0.2em]"
            value={last4}
            onChange={(event) => setLast4(event.target.value.replace(/\D/g, ""))}
          />
        </Field>
      )}
      <NewPinField label="New PIN" value={newPin} onChange={setNewPin} error={problems.newPin} />
      <FormError>{error}</FormError>
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Saving">
        Save PIN
      </Button>
    </form>
  )
}
