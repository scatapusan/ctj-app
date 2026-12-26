"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { lastHere } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Disclosure } from "@/components/ui/disclosure"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { ConsoleEvent, DoorPerson, MaybeSame } from "@/lib/api-types"
import { ageGroup } from "@/lib/insights"
import { numberProblem } from "@/lib/mobile"
import { newId } from "@/lib/new-id"

const NO_DETAILS = { nickname: "", birthday: "", mobile: "", guardian: "", guardianMobile: "", invitedBy: "" }

type Typed = { first: string; last: string } & typeof NO_DETAILS
type Problems = Partial<Record<keyof Typed, string | null>>

const check = (typed: Typed, birthdayUnfinished: boolean): Problems => ({
  first: typed.first.trim() ? null : "Type their first name.",
  last: typed.last.trim() ? null : "Type their last name.",
  birthday: birthdayUnfinished ? "Finish the birthday, or clear it." : null,
  mobile: numberProblem(typed.mobile, { cellphoneOnly: true }),
  guardianMobile: numberProblem(typed.guardianMobile),
})

/**
 * Someone new. Two names and they're in; everything else can wait until they
 * have sat down.
 */
export function NewFaceSheet({
  event,
  startWith,
  canSaveInviter,
  onSaved,
  onExisting,
  onClose,
}: {
  event: ConsoleEvent
  startWith: { first: string; last: string }
  /** False until the database update: there's nowhere to keep the answer, so it isn't asked. */
  canSaveInviter: boolean
  onSaved: (person: DoorPerson) => void
  /** They were on file all along. */
  onExisting: (memberId: string) => void
  onClose: () => void
}) {
  const { call } = useConsole()
  // One id for this person, however many times it takes to get through, so a
  // lost reply can't turn into a second record.
  const [clientId] = useState(newId)
  const form = useRef<HTMLFormElement>(null)
  const [typed, setTyped] = useState<Typed>({ ...startWith, ...NO_DETAILS })
  const [birthdayUnfinished, setBirthdayUnfinished] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [refusals, setRefusals] = useState(0)
  const [saving, setSaving] = useState<"new" | "sure" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [alike, setAlike] = useState<MaybeSame[] | null>(null)

  const { first, last, ...details } = typed
  // More than two names is worth protecting from a stray tap outside the sheet.
  const worthKeeping = birthdayUnfinished || Object.values(details).some(Boolean)

  function change(field: keyof Typed, value: string) {
    setTyped((now) => ({ ...now, [field]: value }))
    setProblems((now) => ({ ...now, [field]: null }))
  }
  const text = (field: keyof Typed) => ({
    value: typed[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => change(field, event.target.value),
    autoComplete: "off",
  })

  // Go to the first thing that's wrong. It may be under "Add details now", folded away.
  useEffect(() => {
    if (refusals === 0) return
    const wrong = [...form.current!.querySelectorAll<HTMLInputElement>("[aria-invalid=true]")]
    // Of the three parts of a birthday, the one still to fill in.
    const next = wrong.find((field) => !field.value) ?? wrong[0]
    const folded = next.closest("details")
    if (folded) folded.open = true
    // In the middle, so what's wrong with it, just below, is in view too.
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: "center" })
  }, [refusals])

  // The message is at the top. With the details open, the button is a long way below it.
  useEffect(() => {
    if (error) form.current?.scrollIntoView()
  }, [error])

  async function save(sure: boolean) {
    setError(null)
    const found = check(typed, birthdayUnfinished)
    setProblems(found)
    if (Object.values(found).some(Boolean)) return setRefusals((count) => count + 1)
    setSaving(sure ? "sure" : "new")
    try {
      const reply = await call<{ memberId: string; attendanceId: string; attendedAt: string }>("/api/admin/checkin/new", {
        method: "POST",
        body: {
          eventId: event.id,
          clientId,
          sure,
          invitedBy: details.invitedBy,
          member: {
            first_name: first,
            last_name: last,
            nickname: details.nickname,
            birthdate: details.birthday,
            contact_number: details.mobile,
            emergency_contact_name: details.guardian,
            emergency_contact_number: details.guardianMobile,
          },
        },
      })
      onSaved({
        ...reply,
        firstName: first.trim(),
        lastName: last.trim(),
        nickname: details.nickname.trim() || null,
        photoUrl: null,
        group: ageGroup(details.birthday || null, event.day),
        core: false,
        isNew: true,
        state: "attended",
        lastSeen: null,
        recent: false,
        birthday: false,
        retreat: null,
      })
    } catch (failure) {
      setSaving(null)
      if (failure instanceof ApiFailure && failure.code === "MAYBE_SAME") setAlike(failure.body?.people as MaybeSame[])
      else setError(messageOf(failure))
    }
  }

  if (alike) {
    return (
      <Sheet
        open
        onClose={onClose}
        title="Is this them?"
        description={`${first.trim()} ${last.trim()} may already be on file.`}
        footer={
          <Button variant="outline" size="lg" className="w-full" busy={saving !== null} busyLabel="Checking in" onClick={() => save(true)}>
            No, someone new
          </Button>
        }
      >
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
        {error && <div className="mt-4"><FormError>{error}</FormError></div>}
      </Sheet>
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="New face"
      dismissible={!worthKeeping}
      footer={
        <div className="flex items-center gap-3">
          {worthKeeping && (
            <Button variant="ghost" size="lg" className="px-3" onClick={onClose}>
              Cancel
            </Button>
          )}
          <Button type="submit" form="new-face" size="lg" className="flex-1" busy={saving !== null} busyLabel="Checking in">
            Check in
          </Button>
        </div>
      }
    >
      <form
        ref={form}
        id="new-face"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!saving) void save(false)
        }}
        className="space-y-4"
      >
        <FormError>{error}</FormError>
        <Field label="First name" error={problems.first}>
          <Input {...text("first")} autoFocus={!startWith.first} autoCapitalize="words" maxLength={80} />
        </Field>
        <Field label="Last name" error={problems.last}>
          <Input {...text("last")} autoFocus={Boolean(startWith.first)} autoCapitalize="words" maxLength={80} />
        </Field>
        <Disclosure title="Add details now" detail="All optional">
          <div className="space-y-4 pb-1">
            <Field label="Nickname">
              <Input {...text("nickname")} maxLength={60} />
            </Field>
            <BirthdayField
              value={typed.birthday}
              error={problems.birthday}
              onChange={(birthday, unfinished) => {
                change("birthday", birthday)
                setBirthdayUnfinished(unfinished)
              }}
            />
            <Field label="Cellphone number" error={problems.mobile}>
              <Input {...text("mobile")} type="tel" maxLength={40} />
            </Field>
            <Field label="Parent or guardian">
              <Input {...text("guardian")} autoCapitalize="words" maxLength={120} />
            </Field>
            <Field label="Their number" error={problems.guardianMobile}>
              <Input {...text("guardianMobile")} type="tel" maxLength={40} />
            </Field>
            {canSaveInviter && (
              <Field label="Who invited them?">
                <Input {...text("invitedBy")} autoCapitalize="words" maxLength={120} />
              </Field>
            )}
          </div>
        </Disclosure>
      </form>
    </Sheet>
  )
}
