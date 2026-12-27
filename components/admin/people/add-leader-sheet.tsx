"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { NewPinSheet, type SignIn } from "@/components/admin/people/new-pin-sheet"
import { TellLeaderSheet, type NewLeader } from "@/components/admin/people/tell-leader-sheet"
import { lastHere } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { LeaderToBe, MaybeSame } from "@/lib/api-types"

type Role = "core" | "admin"
type Alike = LeaderToBe & MaybeSame

/** Give someone a leader sign-in. If they may be on file already, it asks first. */
export function AddLeaderSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const { proof } = useConsole()
  const [signIn, setSignIn] = useState<SignIn | null>(null)
  const [toTell, setToTell] = useState<NewLeader | null>(null)

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title="Add a leader"
        description="They'll be able to sign in to this console."
        dismissible={false}
      >
        <AddLeader
          onClose={onClose}
          onAdded={(next, ledBefore) => {
            onClose()
            // They come in with a code, and don't know it yet.
            if (proof.codes && !next.pin && !ledBefore) setToTell(next)
            else setSignIn({ ...next, noCodes: proof.codes && next.pin !== null })
            onAdded()
          }}
        />
      </Sheet>
      <NewPinSheet signIn={signIn} onDone={() => setSignIn(null)} />
      <TellLeaderSheet leader={toTell} onDone={() => setToTell(null)} />
    </>
  )
}

function AddLeader({ onClose, onAdded }: { onClose: () => void; onAdded: (signIn: SignIn & NewLeader, ledBefore: boolean) => void }) {
  const { call } = useConsole()
  const [email, setEmail] = useState("")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [role, setRole] = useState<Role>("core")
  /** Who it might be, by name. */
  const [alike, setAlike] = useState<Alike[] | null>(null)
  /** Who it is, by email or because the admin said so. */
  const [person, setPerson] = useState<LeaderToBe | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** The page of someone who turned out to be a leader already. */
  const [theirs, setTheirs] = useState<string | null>(null)

  // The form is taller than a phone, and the error is at the end of it.
  const errorAt = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (error) errorAt.current?.scrollIntoView({ block: "center" })
  }, [error])

  const typing = (set: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => {
    set(event.target.value)
    setError(null)
    setTheirs(null)
  }
  function show(step: { alike?: Alike[] | null; person?: LeaderToBe | null }) {
    setError(null)
    if (step.alike !== undefined) setAlike(step.alike)
    if (step.person !== undefined) setPerson(step.person)
  }

  async function send(said: { confirm?: true; memberId?: string; changeEmail?: boolean; sure?: true } = {}) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const reply = await call<{ email: string; pin: string | null }>("/api/admin/invite", {
        method: "POST",
        body: { email, firstName, lastName, role, ...said },
      })
      const name = person?.name ?? `${firstName.trim()} ${lastName.trim()}`
      onAdded({ name, pin: reply.pin, email: reply.email }, person?.leads ?? false)
      return
    } catch (failure) {
      const { code, body, offline } = failure instanceof ApiFailure ? failure : { code: undefined, body: undefined, offline: false }
      if (code === "EXISTS") show({ alike: null, person: body?.person as LeaderToBe })
      else if (code === "MAYBE_SAME") show({ alike: body?.people as Alike[] })
      else {
        if (code === "HAS_ACCESS") {
          show({ alike: null, person: null })
          setTheirs(body?.memberId as string)
        }
        if (offline) setError("No answer, so they may or may not have been added. Try again.")
        else if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
      }
    }
    setBusy(false)
  }

  if (person) {
    return (
      <GiveAccess
        person={person}
        role={role}
        typedEmail={email.trim().toLowerCase()}
        // Picked from the list, so the email that was typed isn't the one on file.
        picked={alike !== null}
        busy={busy}
        error={error}
        onYes={(changeEmail) => void send({ confirm: true, ...(alike && { memberId: person.memberId, changeEmail }) })}
        onBack={() => show({ person: null })}
      />
    )
  }

  if (alike) {
    return (
      <div className="space-y-4" role="group" aria-labelledby="is-this-them">
        <div role="alert">
          <h3 id="is-this-them" className="title-md">
            Is this them?
          </h3>
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">
            {firstName.trim()} {lastName.trim()} may already be on file.
          </p>
        </div>
        <ul className="space-y-2.5">
          {alike.map((one) => (
            <li key={one.memberId} className="rounded-xl border-2 border-dashed border-foreground bg-card px-3.5 py-3">
              <p className="break-words text-lg font-extrabold leading-tight">{one.name}</p>
              <p className="mt-1 break-words text-[0.9375rem] text-muted-foreground">
                {one.nickname && `Called ${one.nickname}. `}
                {one.age === null ? "No birthday on file" : `${one.age} years old`}. {lastHere(one.lastSeen)}.
                <br />
                {one.email ?? "A guest, with no email on file."}
              </p>
              <Button size="sm" className="mt-2.5" disabled={busy} aria-label={`That's them: ${one.name}`} onClick={() => show({ person: one })}>
                That&apos;s them
              </Button>
            </li>
          ))}
        </ul>
        <FormError>{error}</FormError>
        <div className="flex gap-3">
          <Button variant="outline" disabled={busy} onClick={() => show({ alike: null })}>
            Back
          </Button>
          <Button variant="outline" className="flex-1" busy={busy} busyLabel="Adding" onClick={() => void send({ sure: true })}>
            No, someone new
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void send()
      }}
    >
      <Field label="Email" hint="If they're already on file, type the email they check in with and skip the name.">
        <Input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoFocus value={email} onChange={typing(setEmail)} />
      </Field>
      <div className="grid grid-cols-two gap-3">
        <Field label="First name">
          <Input autoComplete="off" value={firstName} onChange={typing(setFirstName)} />
        </Field>
        <Field label="Last name">
          <Input autoComplete="off" value={lastName} onChange={typing(setLastName)} />
        </Field>
      </div>
      <ChoiceGroup<Role>
        legend="What they can do"
        value={role}
        onChange={setRole}
        options={[
          { value: "core", label: "Core leader", hint: CORE_CAN },
          { value: "admin", label: "Admin", hint: ADMIN_CAN },
        ]}
      />
      <div ref={errorAt} className="space-y-2">
        <FormError>{error}</FormError>
        {theirs && (
          <p className="text-[0.9375rem]">
            Lost their PIN, or using another email?{" "}
            <Link href={`/admin/members/${theirs}`} className="link">
              Open their page
            </Link>{" "}
            and change it there.
          </p>
        )}
      </div>
      <div className="flex gap-3">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" className="flex-1" busy={busy} busyLabel="Adding" disabled={!email.trim()}>
          Add leader
        </Button>
      </div>
    </form>
  )
}

/** The last question, about someone who is on file already: how old they are, and which email is right. */
function GiveAccess({
  person,
  role,
  typedEmail,
  picked,
  busy,
  error,
  onYes,
  onBack,
}: {
  person: LeaderToBe
  role: Role
  typedEmail: string
  picked: boolean
  busy: boolean
  error: string | null
  onYes: (changeEmail: boolean) => void
  onBack: () => void
}) {
  const { proof } = useConsole()
  const [use, setUse] = useState<"saved" | "typed" | null>(null)
  const [asked, setAsked] = useState(false)
  const { name, age, email, leads } = person
  const access = role === "admin" ? "admin" : "core"
  // They sign in with it from now on, so guessing wrong locks them out.
  const whichEmail = picked && email !== null

  return (
    <form
      noValidate
      className="space-y-4"
      aria-labelledby="give-access"
      onSubmit={(event) => {
        event.preventDefault()
        setAsked(true)
        if (whichEmail && !use) return event.currentTarget.querySelector("input")!.focus()
        onYes(use === "typed")
      }}
    >
      <h3 id="give-access" className="title-md" role="alert">
        {picked
          ? `Give ${name} ${access} access?`
          : `That email belongs to ${name}, who ${age === null ? "has no birthday on file" : `is ${age}`}. Give them ${access} access?`}
      </h3>
      <p className="text-[0.9375rem] text-muted-foreground">
        {role === "admin" ? ADMIN_CAN : CORE_CAN}{" "}
        {proof.codes
          ? "They sign in with a code we send to their email, so make sure that it's really theirs."
          : leads
            ? "They keep the PIN they have."
            : "They get a new PIN. You'll see it once, to give to them."}
        {!leads && " If they had a PIN for their own page, it stops working."}
      </p>
      {(age === null || age < 18) && <MinorWarning name={name} age={age} />}
      {whichEmail && (
        <ChoiceGroup
          legend="Which email should they use?"
          value={use}
          onChange={setUse}
          error={asked && !use ? "Pick one. They sign in and check in with it." : null}
          options={[
            { value: "saved", label: <span className="break-all">{email}</span>, hint: "The one on file. Nothing changes." },
            { value: "typed", label: <span className="break-all">{typedEmail}</span>, hint: "The one you typed. It replaces the one on file." },
          ]}
        />
      )}
      {picked && !email && (
        <p className="break-words text-[0.9375rem]">
          They&apos;re on file as a guest. This makes them a member, and they sign in and check in with {typedEmail}.
        </p>
      )}
      <FormError>{error}</FormError>
      <div className="space-y-2.5">
        <Button type="submit" className="w-full" busy={busy} busyLabel="Giving access">
          Give them access
        </Button>
        <Button variant="outline" className="w-full" disabled={busy} onClick={onBack}>
          {picked ? "Back" : "Use a different email"}
        </Button>
      </div>
    </form>
  )
}

export const CORE_CAN = "Runs the door, sees everyone's numbers, addresses and parents' details, and can correct them."
export const ADMIN_CAN = "Everything a core leader can, plus adding and removing leaders, deleting people and opening retreats."

/** An adult decision, so it is said plainly before anyone taps yes. */
export function MinorWarning({ name, age }: { name: string; age: number | null }) {
  return (
    <p className="rounded-lg border-2 border-foreground bg-secondary px-3.5 py-3 text-[0.9375rem] font-bold text-foreground">
      {age === null ? `${name} has no birthday on file and may be under 18.` : `${name} is ${age}, under 18.`} This opens other young
      people&apos;s addresses, numbers and parents&apos; details to them.
    </p>
  )
}
