"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { PinDeclined, useConsole } from "@/components/admin/console"
import { NewPinSheet, type SignIn } from "@/components/admin/people/new-pin-sheet"
import { Button } from "@/components/ui/button"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure, messageOf } from "@/lib/api-client"

type Role = "core" | "admin"
interface OnFile {
  name: string
  age: number | null
}

/** Give someone a leader sign-in. An email that is already someone's asks first. */
export function AddLeaderSheet({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: () => void }) {
  const [signIn, setSignIn] = useState<SignIn | null>(null)

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title="Add a leader"
        description="They'll be able to sign in to this console."
        dismissible={false}
      >
        <AddLeaderForm
          onClose={onClose}
          onAdded={(next) => {
            onClose()
            setSignIn(next)
            onAdded()
          }}
        />
      </Sheet>
      <NewPinSheet signIn={signIn} onDone={() => setSignIn(null)} />
    </>
  )
}

function AddLeaderForm({ onClose, onAdded }: { onClose: () => void; onAdded: (signIn: SignIn) => void }) {
  const { call } = useConsole()
  const [email, setEmail] = useState("")
  const [firstName, setFirstName] = useState("")
  const [lastName, setLastName] = useState("")
  const [role, setRole] = useState<Role>("core")
  const [onFile, setOnFile] = useState<OnFile | null>(null)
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

  async function send(confirm: boolean) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const reply = await call<{ email: string; pin: string | null }>("/api/admin/invite", {
        method: "POST",
        body: { email, firstName, lastName, role, confirm },
      })
      onAdded({ name: onFile?.name ?? `${firstName.trim()} ${lastName.trim()}`, pin: reply.pin, email: reply.email })
      return
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.code === "EXISTS") setOnFile(failure.body?.person as OnFile)
      else if (failure instanceof ApiFailure && failure.code === "HAS_ACCESS") {
        setTheirs(failure.body?.memberId as string)
        setError(messageOf(failure))
      } else if (failure instanceof ApiFailure && failure.offline) {
        setError(
          "No answer, so they may or may not have been added. Try again.",
        )
      } else if (!(failure instanceof PinDeclined)) setError(messageOf(failure))
    }
    setBusy(false)
  }

  if (onFile) {
    const minor = onFile.age !== null && onFile.age < 18
    return (
      <div className="space-y-4" role="group" aria-labelledby="on-file">
        <p id="on-file" className="title-md" role="alert">
          That email is {onFile.name}&apos;s, {onFile.age === null ? "with no birthday on file" : onFile.age}. Give them{" "}
          {role === "admin" ? "admin" : "core"} access?
        </p>
        <p className="text-[15px] text-muted-foreground">
          {role === "admin" ? ADMIN_CAN : CORE_CAN} If they&apos;ve chosen a PIN, they keep it.
        </p>
        {(minor || onFile.age === null) && <MinorWarning name={onFile.name} age={onFile.age} />}
        <FormError>{error}</FormError>
        <div className="space-y-2.5">
          <Button className="w-full" busy={busy} busyLabel="Giving access" onClick={() => void send(true)}>
            Give them access
          </Button>
          <Button
            variant="outline"
            className="w-full"
            disabled={busy}
            onClick={() => {
              setOnFile(null)
              setError(null)
            }}
          >
            Use a different email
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
        void send(false)
      }}
    >
      <Field label="Email" hint="If they're already on file, type the email they check in with and skip the name.">
        <Input type="email" inputMode="email" autoComplete="off" autoCapitalize="none" autoFocus value={email} onChange={typing(setEmail)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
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
          <p className="text-[15px]">
            Lost their PIN?{" "}
            <Link href={`/admin/members/${theirs}`} className="link">
              Open their page
            </Link>{" "}
            and reset it there.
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

export const CORE_CAN = "Runs the door, sees everyone's numbers, addresses and parents' details, and can correct them."
export const ADMIN_CAN = "Everything a core leader can, plus adding and removing leaders, deleting people and opening retreats."

/** An adult decision, so it is said plainly before anyone taps yes. */
export function MinorWarning({ name, age }: { name: string; age: number | null }) {
  return (
    <p className="rounded-lg border-2 border-foreground bg-secondary px-3.5 py-3 text-[15px] font-bold text-foreground">
      {age === null ? `${name} has no birthday on file and may be under 18.` : `${name} is ${age}, under 18.`} This opens other young
      people&apos;s addresses, numbers and parents&apos; details to them.
    </p>
  )
}
