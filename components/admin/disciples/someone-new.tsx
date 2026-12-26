"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { NobodyCalled } from "@/components/admin/disciples/pick-person"
import { typedName } from "@/components/admin/door/typed-name"
import { lastHere } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { DisciplePerson, MaybeSame } from "@/lib/api-types"
import { numberProblem } from "@/lib/mobile"
import { newId } from "@/lib/new-id"

/** All we know about someone who was put on file a moment ago. */
const newlyOnFile = (memberId: string, firstName: string, lastName: string): DisciplePerson => ({
  memberId,
  firstName,
  lastName,
  nickname: null,
  photoUrl: null,
  group: null,
  core: false,
  minor: true,
  guest: true,
  lastSeen: null,
  lastMet: null,
  lastOneOnOne: null,
  covered: [],
  milestones: { completed_reach: false, completed_fresh_start: false, completed_freedom_day: false, completed_grand_day: false, baptized_in_water: false },
  wrote: { discipler: null, disciples: null, prospects: null, lifelineLeader: null },
})

/** Under a search over everyone: for whoever isn't on file yet. */
export function OrSomeoneNew({ typed, found, onNew }: { typed: string; found: number; onNew: () => void }) {
  return (
    <>
      {typed && found === 0 && <NobodyCalled typed={typed}>Not on file yet? Add them here. A name is enough.</NobodyCalled>}
      <Button variant="outline" className="w-full" onClick={onNew}>
        Add someone new
      </Button>
    </>
  )
}

/**
 * Someone who came to a Lifeline and isn't on file. Like at the door, two names
 * are enough, and it asks before making a second record of anyone.
 */
export function SomeoneNew({
  lifelineId,
  typed,
  onAdded,
  onExisting,
  onBack,
}: {
  lifelineId: string
  /** What was in the search box. */
  typed: string
  onAdded: (person: DisciplePerson) => void
  /** They were on file all along. */
  onExisting: (memberId: string) => void
  onBack: () => void
}) {
  const { call } = useConsole()
  // One id for this person, however many times it takes to get through.
  const [clientId] = useState(newId)
  const [name, setName] = useState(() => typedName(typed))
  const [mobile, setMobile] = useState("")
  const [refusals, setRefusals] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [alike, setAlike] = useState<MaybeSame[] | null>(null)
  const form = useRef<HTMLFormElement>(null)

  const problems = {
    first: name.first.trim() ? null : "Type their first name.",
    last: name.last.trim() ? null : "Type their last name.",
    mobile: numberProblem(mobile, { cellphoneOnly: true }),
  }
  // Nothing is wrong yet with a form nobody has sent.
  const shown = refusals > 0 ? problems : null

  useEffect(() => {
    if (refusals > 0) form.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus()
  }, [refusals])

  async function save(sure: boolean) {
    setSaving(true)
    setError(null)
    try {
      const { memberId } = await call<{ memberId: string }>("/api/admin/members", {
        method: "POST",
        body: { lifelineId, clientId, sure, member: { first_name: name.first, last_name: name.last, contact_number: mobile } },
      })
      onAdded(newlyOnFile(memberId, name.first.trim(), name.last.trim()))
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.code === "MAYBE_SAME") setAlike(failure.body?.people as MaybeSame[])
      else setError(messageOf(failure))
      setSaving(false)
    }
  }

  if (alike) {
    return (
      <div className="space-y-4">
        <p role="alert" className="font-bold">
          {name.first.trim()} {name.last.trim()} may already be on file. Is this them?
        </p>
        <ul className="space-y-2">
          {alike.map((person) => (
            <li key={person.memberId} className="flex items-center gap-3 rounded-xl border-2 border-dashed border-foreground bg-card py-2.5 pl-3.5 pr-2.5">
              <div className="min-w-0 flex-1">
                <p className="break-words text-lg font-extrabold leading-tight">{person.name}</p>
                <p className="mt-0.5 text-[15px] text-muted-foreground">
                  {person.nickname && <>Called {person.nickname}. </>}
                  {lastHere(person.lastSeen)}.
                </p>
              </div>
              <Button size="sm" className="shrink-0" onClick={() => onExisting(person.memberId)} aria-label={`That's them: ${person.name}`}>
                That&apos;s them
              </Button>
            </li>
          ))}
        </ul>
        <FormError>{error}</FormError>
        <Button variant="outline" className="w-full" busy={saving} busyLabel="Adding" onClick={() => save(true)}>
          No, someone new
        </Button>
      </div>
    )
  }

  return (
    <form
      ref={form}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (saving) return
        if (Object.values(problems).some(Boolean)) setRefusals((count) => count + 1)
        else void save(false)
      }}
    >
      <FormError>{error}</FormError>
      <Field label="First name" error={shown?.first}>
        <Input autoComplete="off" autoCapitalize="words" maxLength={80} value={name.first} onChange={(event) => setName({ ...name, first: event.target.value })} />
      </Field>
      <Field label="Last name" error={shown?.last}>
        <Input autoComplete="off" autoCapitalize="words" maxLength={80} value={name.last} onChange={(event) => setName({ ...name, last: event.target.value })} />
      </Field>
      <Field label="Cellphone number" optional error={shown?.mobile}>
        <Input type="tel" autoComplete="off" maxLength={40} value={mobile} onChange={(event) => setMobile(event.target.value)} />
      </Field>
      <div className="flex gap-3">
        <Button variant="outline" onClick={onBack} disabled={saving}>
          Back
        </Button>
        <Button type="submit" className="flex-1" busy={saving} busyLabel="Adding">
          Add them
        </Button>
      </div>
    </form>
  )
}
