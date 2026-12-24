"use client"

import { useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { Button } from "@/components/ui/button"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Disclosure } from "@/components/ui/disclosure"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet } from "@/components/ui/sheet"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { ConsoleEvent, DoorPerson, MaybeSame } from "@/lib/api-types"
import { ageGroup } from "@/lib/insights"
import { shortDay } from "@/lib/manila"

const NO_DETAILS = { nickname: "", birthday: "", mobile: "", guardian: "", guardianMobile: "", invitedBy: "" }

/**
 * Someone new. Two names and they're in; everything else can wait until they
 * have sat down.
 */
export function NewFaceSheet({
  event,
  startWith,
  onSaved,
  onExisting,
  onClose,
}: {
  event: ConsoleEvent
  startWith: { first: string; last: string }
  onSaved: (person: DoorPerson) => void
  /** They were on file all along. */
  onExisting: (memberId: string) => void
  onClose: () => void
}) {
  const { call } = useConsole()
  // One id for this person, however many times it takes to get through, so a
  // lost reply can't turn into a second record.
  const [clientId] = useState(() => crypto.randomUUID())
  const firstName = useRef<HTMLInputElement>(null)
  const lastName = useRef<HTMLInputElement>(null)
  const [names, setNames] = useState(startWith)
  const [details, setDetails] = useState(NO_DETAILS)
  const [birthdayUnfinished, setBirthdayUnfinished] = useState(false)
  const [asked, setAsked] = useState(false)
  const [saving, setSaving] = useState<"new" | "sure" | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [alike, setAlike] = useState<MaybeSame[] | null>(null)

  const change = (patch: Partial<typeof NO_DETAILS>) => setDetails((now) => ({ ...now, ...patch }))
  const missing = (name: string, label: string) => (asked && !name.trim() ? `Type their ${label}.` : null)
  // More than two names is worth protecting from a stray tap outside the sheet.
  const worthKeeping = birthdayUnfinished || Object.values(details).some(Boolean)

  async function save(sure: boolean) {
    setAsked(true)
    setError(null)
    if (!names.first.trim()) return firstName.current?.focus()
    if (!names.last.trim()) return lastName.current?.focus()
    if (birthdayUnfinished) return
    setSaving(sure ? "sure" : "new")
    try {
      const reply = await call<{ memberId: string; attendanceId: string | null; attendedAt: string }>("/api/admin/checkin/new", {
        method: "POST",
        body: {
          eventId: event.id,
          clientId,
          sure,
          invitedBy: details.invitedBy,
          member: {
            first_name: names.first,
            last_name: names.last,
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
        firstName: names.first.trim(),
        lastName: names.last.trim(),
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
        description={`${names.first.trim()} ${names.last.trim()} may already be on file.`}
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
                  {person.lastSeen ? `Last here ${shortDay(person.lastSeen.day)}.` : "Never been on a list."}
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
        id="new-face"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!saving) void save(false)
        }}
        className="space-y-4"
      >
        <FormError>{error}</FormError>
        <Field label="First name" error={missing(names.first, "first name")}>
          <Input
            ref={firstName}
            autoFocus={!startWith.first}
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            value={names.first}
            onChange={(event) => setNames({ ...names, first: event.target.value })}
          />
        </Field>
        <Field label="Last name" error={missing(names.last, "last name")}>
          <Input
            ref={lastName}
            autoFocus={Boolean(startWith.first)}
            autoComplete="off"
            autoCapitalize="words"
            maxLength={80}
            value={names.last}
            onChange={(event) => setNames({ ...names, last: event.target.value })}
          />
        </Field>
        <Disclosure title="Add details now" detail="All optional">
          <div className="space-y-4 pb-1">
            <Field label="Nickname">
              <Input autoComplete="off" maxLength={60} value={details.nickname} onChange={(event) => change({ nickname: event.target.value })} />
            </Field>
            <BirthdayField
              value={details.birthday}
              error={asked && birthdayUnfinished ? "Finish the birthday, or clear it." : null}
              onChange={(birthday, unfinished) => {
                change({ birthday })
                setBirthdayUnfinished(unfinished)
              }}
            />
            <Field label="Cellphone">
              <Input type="tel" autoComplete="off" maxLength={40} value={details.mobile} onChange={(event) => change({ mobile: event.target.value })} />
            </Field>
            <Field label="Parent or guardian">
              <Input autoComplete="off" autoCapitalize="words" maxLength={120} value={details.guardian} onChange={(event) => change({ guardian: event.target.value })} />
            </Field>
            <Field label="Their number">
              <Input
                type="tel"
                autoComplete="off"
                maxLength={40}
                value={details.guardianMobile}
                onChange={(event) => change({ guardianMobile: event.target.value })}
              />
            </Field>
            <Field label="Who invited them?">
              <Input autoComplete="off" autoCapitalize="words" maxLength={120} value={details.invitedBy} onChange={(event) => change({ invitedBy: event.target.value })} />
            </Field>
          </div>
        </Disclosure>
      </form>
    </Sheet>
  )
}
