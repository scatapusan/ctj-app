"use client"

import { useCallback, useEffect, useRef, useState } from "react"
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
import { newPinProblem } from "@/lib/pin"

type Ask = "birthdate" | "mobile"

interface PinStatus {
  needed: boolean
  asks: Ask[]
  askLeader: boolean
}

type OnOpen = (pin: string, profile: Profile) => void

/**
 * Get past the PIN, whatever state it's in: type it, choose one for the first
 * time, or be sent to a leader. Shows nothing about the person until then.
 */
export function AskPin({ memberId, onOpen }: { memberId: string; onOpen: OnOpen }) {
  const [status, setStatus] = useState<PinStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Said above the PIN box, when choosing one just turned into typing one. */
  const [note, setNote] = useState<string | null>(null)

  const check = useCallback(async () => {
    setError(null)
    try {
      setStatus(await api<PinStatus>("/api/attend/pin-setup", { method: "POST", body: { memberId } }))
    } catch (failure) {
      setError(messageOf(failure))
    }
  }, [memberId])
  useEffect(() => {
    void check()
  }, [check])

  if (error) return <LoadError message={error} onRetry={check} />
  if (!status) {
    return (
      <div role="status" className="space-y-3">
        <span className="sr-only">Sandali lang</span>
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-full" />
      </div>
    )
  }
  if (!status.needed) return <EnterPin memberId={memberId} note={note} onOpen={onOpen} onUnset={check} />
  if (status.askLeader) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4">
        <h2 className="title-md">Kailangan mo ng leader dito</h2>
        <p className="mt-1 text-[15px]">
          Wala ka pang PIN, at sila ang maglalagay ng una para sigurado kaming ikaw &apos;to. Kapag nabigyan ka na, balik ka lang dito.
        </p>
      </div>
    )
  }
  return (
    <ChoosePin
      memberId={memberId}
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
      setError("I-type ang PIN mo.")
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
      {note && <p className="rounded-xl bg-secondary px-4 py-3 text-[15px] font-bold">{note}</p>}
      <div aria-live="assertive">
        <Field label="PIN mo" error={error}>
          <PinField ref={input} autoComplete="current-password" enterKeyHint="go" autoFocus value={pin} onValueChange={setPin} />
        </Field>
      </div>
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Binubuksan">
        Buksan
      </Button>
      <p className="text-[15px] text-muted-foreground">Nakalimutan mo? Sabihin sa leader para ma-reset.</p>
    </form>
  )
}

function ChoosePin({
  memberId,
  asks,
  onOpen,
  onHasPin,
}: {
  memberId: string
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

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus()
  }, [problems])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    const found: typeof problems = {}
    if (asks.includes("birthdate") && !birthdate) found.birthdate = "Ilagay ang buong birthday mo."
    if (asks.includes("mobile") && last4.length !== 4) found.last4 = "Ilagay ang huling 4 digits."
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
          body: {
            memberId,
            newPin,
            ...(asks.includes("birthdate") && { birthdate }),
            ...(asks.includes("mobile") && { mobileLast4: last4 }),
          },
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
        onHasPin(saved ? "Na-save na ang PIN mo. I-type mo lang para mabuksan." : "May PIN ka na pala. I-type mo lang.")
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
        <h2 className="title-lg">Gawa muna tayo ng PIN mo</h2>
        <p className="mt-1 text-muted-foreground">Para ikaw at ang leaders lang ang makakakita ng details mo.</p>
      </div>
      {asks.includes("birthdate") && (
        <BirthdayField
          label="Birthday mo"
          value={birthdate}
          error={problems.birthdate}
          hint="Para sigurado kaming ikaw 'to."
          onChange={(value) => setBirthdate(value)}
        />
      )}
      {asks.includes("mobile") && (
        <Field label="Huling 4 digits ng cellphone mo" error={problems.last4} hint="Yung number na binigay mo sa amin dati.">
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
      <NewPinField label="Bagong PIN" value={newPin} onChange={setNewPin} error={problems.newPin} />
      <FormError>{error}</FormError>
      <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="Sine-save">
        I-save ang PIN
      </Button>
    </form>
  )
}
