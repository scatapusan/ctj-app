"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import type { FoundPerson, RetreatAnswers, Typed } from "@/components/public/find-me"
import { findProblems, readAnswers, SETTLES, type Answers, type Asking, type Problems } from "@/components/public/retreat/answers"
import { useIsHere } from "@/components/public/retreat/use-is-here"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { ChoiceGroup } from "@/components/ui/choice"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PhotoField } from "@/components/ui/photo-field"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
import { newId } from "@/lib/new-id"
import type { PublicEvent } from "@/lib/public-events"
import type { RetreatSelection } from "@/lib/types"
import { uploadPhoto } from "@/lib/upload-photo"
import { useDraft } from "@/lib/use-draft"

/** Someone on the retreat's list, as far as this screen may know them. */
export interface SignedUp {
  person: FoundPerson
  /** Known only when they just typed it. */
  lastName?: string
  answers: RetreatAnswers
  /** They filled in the form for new people, and we had them on file already. */
  known?: boolean
}

interface AnswersFormProps {
  event: Pick<PublicEvent, "id" | "day">
  /** Null for someone who isn't on file yet. */
  person: FoundPerson | null
  /** Given when they're correcting a sign-up that's already there. */
  onFile?: RetreatAnswers | null
  /** What they searched with, so they don't type it twice. */
  typed?: Typed
  /** A leader is adding them at the door, so they count as here. */
  walkIn?: boolean
  onSent: (result: SignedUp) => void
  /** The person we found isn't them. */
  onNotMe?: () => void
  /** What was kept from before is somebody else's. */
  onStartOver?: () => void
}

const CATEGORIES: { value: RetreatSelection; label: string; hint: string }[] = [
  { value: "youth", label: "Youth", hint: "12 to 22" },
  { value: "ya", label: "YA / Singles", hint: "23 and up" },
  { value: "core", label: "Core", hint: "One of the core leaders" },
]

const NOTHING_TYPED: Typed = { email: "", mobile: "" }

export function AnswersForm({
  event,
  person,
  onFile = null,
  typed = NOTHING_TYPED,
  walkIn = false,
  onSent,
  onNotMe,
  onStartOver,
}: AnswersFormProps) {
  const isNew = !person
  const asking: Asking = { isNew, onFile, knownCore: person?.core === true, walkIn, eventDay: event.day }
  const who = person?.id ?? (typed.email || typed.mobile || "new")
  const [blank] = useState<Answers>(() => ({
    clientId: newId(),
    firstName: "",
    lastName: "",
    nickname: "",
    birthdate: "",
    mobile: typed.mobile,
    address: "",
    email: typed.email,
    choice: onFile?.is_core ? "core" : (onFile?.category ?? null),
    guardianName: "",
    guardianNumber: "",
  }))
  const draft = useDraft<Answers>(`retreat:${event.id}:${who}${onFile ? ":edit" : ""}`, blank)
  const answers = draft.value
  const { selection, category, tooYoung, minor, asksPhoto, needsPhoto } = readAnswers(answers, asking)

  const [photo, setPhoto] = useState<File | null>(null)
  const [consent, setConsent] = useState(false)
  const [guardianConsent, setGuardianConsent] = useState(false)
  const [birthdayUnfinished, setBirthdayUnfinished] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const form = useRef<HTMLFormElement>(null)
  const here = useIsHere()

  // A name that's there before anyone has typed was kept from an earlier try,
  // and on a shared phone that may have been a brother's.
  const touched = useRef(false)
  const [keptFor, setKeptFor] = useState("")
  useEffect(() => {
    if (!touched.current) setKeptFor(answers.firstName)
  }, [answers.firstName])

  function change(patch: Partial<Answers>) {
    touched.current = true
    draft.change(patch)
    forget(...(Object.keys(patch) as (keyof Answers)[]).flatMap((key) => [key, ...(SETTLES[key] ?? [])]))
  }

  function forget(...keys: (keyof Problems)[]) {
    setProblems((now) => Object.fromEntries(Object.entries(now).filter(([key]) => !keys.includes(key as keyof Problems))))
  }

  function show(found: Problems) {
    setProblems(found)
    const first = form.current?.querySelector(`[data-ask="${Object.keys(found)[0]}"]`)
    first?.scrollIntoView?.({ block: "center" })
    first?.querySelector<HTMLElement>("input:not([hidden]), select, button")?.focus({ preventScroll: true })
  }

  async function submit(submitted: React.FormEvent) {
    submitted.preventDefault()
    if (busy) return
    setError(null)
    const found = findProblems(answers, asking, { hasPhoto: photo !== null, consent, guardianConsent, birthdayUnfinished })
    if (Object.keys(found).length > 0) return show(found)
    setProblems({})
    setBusy(true)
    try {
      let photoPath: string | null = null
      if (asksPhoto && photo) {
        try {
          photoPath = await uploadPhoto(photo, "baby")
        } catch (failure) {
          show({ photo: `The photo wasn't sent. ${messageOf(failure)} Your answers are still here.` })
          return
        }
      }
      const result = await send(photoPath)
      draft.clear()
      if (here.current) onSent(result)
    } catch (failure) {
      // A birthday that isn't the one we have, or an email that's someone else's.
      const box = failure instanceof ApiFailure ? failure.body?.field : undefined
      if (box === "birthdate" || box === "email") show({ [box]: messageOf(failure) })
      else setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  async function send(photoPath: string | null): Promise<SignedUp> {
    const gaveGuardian = minor && answers.guardianName.trim() !== ""
    const retreat = {
      birthdate: answers.birthdate,
      category,
      is_core: selection === "core",
      ...(photoPath && { baby_photo_url: photoPath }),
      ...(gaveGuardian && { guardian_name: answers.guardianName.trim(), guardian_contact: answers.guardianNumber.trim() }),
    }
    const kept: RetreatAnswers = {
      category,
      is_core: selection === "core",
      has_baby_photo: photoPath !== null || onFile?.has_baby_photo === true,
      has_guardian: gaveGuardian || onFile?.has_guardian === true,
    }
    const url = "/api/attend/retreat-register"

    if (onFile && person) {
      await api(url, { method: "PATCH", body: { eventId: event.id, memberId: person.id, retreat } })
      return { person, answers: kept }
    }

    const lastName = answers.lastName.trim()
    const newcomer = {
      clientId: answers.clientId,
      email: answers.email.trim(),
      member: {
        first_name: answers.firstName.trim(),
        last_name: lastName,
        nickname: answers.nickname.trim(),
        contact_number: answers.mobile.trim(),
        address: answers.address.trim(),
      },
    }
    const saved = await api<{ memberId: string; firstName: string; known: boolean; attendedAt: string | null }>(url, {
      method: "POST",
      body: {
        eventId: event.id,
        retreat,
        ...(person ? { memberId: person.id } : newcomer),
        privacyConsent: consent,
        guardianConsent: minor && guardianConsent,
        walkIn,
      },
    })
    const now = { state: walkIn ? "attended" : "registered", attendedAt: saved.attendedAt } as const
    if (person) return { person: { ...person, ...now }, answers: kept }
    const added = { id: saved.memberId, firstName: saved.firstName, lastInitial: `${lastName[0].toUpperCase()}.`, arrival: null, core: false, ...now }
    return { person: added, lastName, answers: kept, known: saved.known }
  }

  const text = (key: keyof Answers) => ({
    value: answers[key] ?? "",
    onChange: (changed: React.ChangeEvent<HTMLInputElement>) => change({ [key]: changed.target.value }),
  })

  const birthday = (
    <div data-ask="birthdate">
      <BirthdayField
        value={answers.birthdate}
        error={problems.birthdate}
        onChange={(birthdate, unfinished) => {
          change({ birthdate })
          setBirthdayUnfinished(unfinished)
        }}
      />
    </div>
  )

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-5">
      {onNotMe && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => {
            draft.clear()
            onNotMe()
          }}
        >
          {walkIn ? "That's not them" : "That's not me"}
        </Button>
      )}
      {isNew && keptFor && (
        <div className="rounded-xl bg-secondary px-4 pt-3 text-[0.9375rem]">
          <p>
            We kept what <strong className="break-words font-extrabold">{keptFor}</strong> started typing.
          </p>
          <button
            type="button"
            onClick={() => {
              draft.clear()
              onStartOver?.()
            }}
            className="link min-h-11"
          >
            {walkIn ? "Not them? Start over" : "Not you? Start over"}
          </button>
        </div>
      )}
      {isNew && (
        <>
          <div data-ask="firstName">
            <Field label="First name" error={problems.firstName}>
              <Input autoComplete="given-name" autoCapitalize="words" maxLength={80} {...text("firstName")} />
            </Field>
          </div>
          <div data-ask="lastName">
            <Field label="Last name" error={problems.lastName}>
              <Input autoComplete="family-name" autoCapitalize="words" maxLength={80} {...text("lastName")} />
            </Field>
          </div>
          <Field label="Nickname" optional>
            <Input autoComplete="nickname" autoCapitalize="words" maxLength={60} {...text("nickname")} />
          </Field>
        </>
      )}
      {birthday}

      {tooYoung ? (
        <p role="status" className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4 font-bold">
          The retreat is for ages 12 and up. Please talk to a leader first. They can help you.
        </p>
      ) : (
        <>
          {isNew && (
            <>
              <div data-ask="mobile">
                <Field label="Cellphone number" optional={minor} error={problems.mobile}>
                  <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="0917 123 4567" maxLength={40} {...text("mobile")} />
                </Field>
              </div>
              <div data-ask="email">
                <Field label="Email" optional hint="So we can find you faster next time." error={problems.email}>
                  <Input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={254}
                    {...text("email")}
                  />
                </Field>
              </div>
              <Field label="Address" optional>
                <Input autoComplete="street-address" maxLength={300} placeholder="Street, barangay, city" {...text("address")} />
              </Field>
            </>
          )}

          <div data-ask="choice">
            <ChoiceGroup
              legend="Which group are you in?"
              value={selection}
              onChange={(choice) => change({ choice })}
              options={CATEGORIES}
              error={problems.choice}
            />
          </div>

          {minor && (
            <section className="space-y-4 rounded-2xl border-2 border-foreground bg-card px-4 pb-5 pt-4">
              <div>
                <h2 className="title-md">Your parent or guardian</h2>
                <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
                  {onFile?.has_guardian
                    ? "We have them on file already. Fill this in only to change something."
                    : "You'll be under 18 at the retreat, so we need someone to call in an emergency."}
                </p>
              </div>
              <div data-ask="guardianName">
                <Field label="Their name" optional={onFile?.has_guardian} error={problems.guardianName}>
                  <Input autoComplete="off" autoCapitalize="words" maxLength={120} {...text("guardianName")} />
                </Field>
              </div>
              <div data-ask="guardianNumber">
                <Field label="Their cellphone number" optional={onFile?.has_guardian} error={problems.guardianNumber}>
                  <Input type="tel" inputMode="tel" autoComplete="off" placeholder="0917 123 4567" maxLength={40} {...text("guardianNumber")} />
                </Field>
              </div>
            </section>
          )}

          {asksPhoto && (
            <div data-ask="photo">
              <PhotoField
                label="Your baby or childhood photo"
                optional={!needsPhoto}
                hint={
                  onFile?.has_baby_photo
                    ? "We have your photo already. Pick another only if you want to change it."
                    : walkIn
                      ? "It's for a game at the retreat. Skip it if they don't have one with them."
                      : "It's for a game at the retreat, so pick one you're happy for others to see."
                }
                error={problems.photo}
                file={photo}
                onFile={(file) => {
                  setPhoto(file)
                  forget("photo")
                }}
                disabled={busy}
              />
            </div>
          )}

          {!onFile && (
            <div className="space-y-3 pt-1">
              {walkIn && <p className="text-[0.9375rem] font-bold">Hand them the phone for this part, or read it to them.</p>}
              <div data-ask="consent">
                <CheckRow
                  checked={consent}
                  error={problems.consent}
                  onCheckedChange={(checked) => {
                    setConsent(checked)
                    forget("consent")
                  }}
                >
                  It&apos;s okay for CTJCC Marikina to keep and use my details, as explained in the{" "}
                  <Link href="/privacy" target="_blank" className="link">
                    privacy policy
                  </Link>
                  .
                </CheckRow>
              </div>
              {minor && (
                <div data-ask="guardianConsent">
                  <CheckRow
                    checked={guardianConsent}
                    error={problems.guardianConsent}
                    onCheckedChange={(checked) => {
                      setGuardianConsent(checked)
                      forget("guardianConsent")
                    }}
                  >
                    My parent or guardian knows I&apos;m joining, and it&apos;s okay with them that I give these details.
                  </CheckRow>
                </div>
              )}
            </div>
          )}

          <FormError>{error}</FormError>
          {Object.keys(problems).length > 0 && (
            <p role="alert" className="font-bold text-destructive">
              Something above still needs fixing.
            </p>
          )}
          <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel={asksPhoto && photo ? "Sending the photo" : "One moment"}>
            {onFile ? "Save" : walkIn ? "Check them in" : "Sign me up"}
          </Button>
        </>
      )}
    </form>
  )
}
