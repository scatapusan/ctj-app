"use client"

import { useEffect, useRef, useState } from "react"
import type { SendCheckIn } from "@/components/public/check-in/check-in"
import { emailSlip } from "@/components/public/check-in/email-slip"
import { SendError } from "@/components/public/check-in/send-error"
import { useReady } from "@/components/public/check-in/use-ready"
import { Step } from "@/components/public/step"
import { BirthdayField } from "@/components/ui/birthday-field"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { Field } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiFailure } from "@/lib/api-client"
import { treatAsMinor } from "@/lib/insights"
import { ageOn } from "@/lib/manila"
import { mobileKey } from "@/lib/mobile"
import { useDraft } from "@/lib/use-draft"
import { isEmail } from "@/lib/validate"

/** What someone typed while looking for themselves. */
export interface Typed {
  email: string
  mobile: string
}

interface Card {
  /** Made with the card, so sending it twice still makes one person. */
  clientId: string
  firstName: string
  lastName: string
  nickname: string
  birthdate: string
  mobile: string
  email: string
  invitedBy: string
  guardianName: string
  guardianMobile: string
  guardianMobileUnknown: boolean
  consent: boolean
  guardianConsent: boolean
}

type Problems = Partial<Record<keyof Card, string>>

const draftKey = (eventId: string) => `first-timer:${eventId}`

export function dropDraft(eventId: string) {
  try {
    window.sessionStorage.removeItem(draftKey(eventId))
  } catch {
    // Storage is blocked, so there's no draft either.
  }
}

/** An unfinished card under a different email or number is someone else's. */
export function keepDraftOnlyFor(eventId: string, typed: Typed) {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(draftKey(eventId)) ?? "{}") as Partial<Card>
    const otherEmail = typed.email && saved.email && saved.email.trim().toLowerCase() !== typed.email
    const otherMobile = typed.mobile && saved.mobile && mobileKey(saved.mobile) !== mobileKey(typed.mobile)
    if (otherEmail || otherMobile) dropDraft(eventId)
  } catch {
    dropDraft(eventId)
  }
}

/** crypto.randomUUID only exists on https, and some phones open the site by its plain address. */
function newId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-")
}

const blankCard = (typed: Typed): Card => ({
  clientId: newId(),
  firstName: "",
  lastName: "",
  nickname: "",
  birthdate: "",
  mobile: typed.mobile,
  email: typed.email,
  invitedBy: "",
  guardianName: "",
  guardianMobile: "",
  guardianMobileUnknown: false,
  consent: false,
  guardianConsent: false,
})

/** A Philippine mobile, or a number from abroad: people visit home for Christmas. */
const canCall = (text: string) => mobileKey(text) !== null || /^\+\d{8,}$/.test(text.replace(/[\s()-]/g, ""))

function check(card: Card, birthdayUnfinished: boolean): Problems {
  const problems: Problems = {}
  const minor = Boolean(card.birthdate) && treatAsMinor(card.birthdate)
  if (!card.firstName.trim()) problems.firstName = "What's your first name?"
  if (!card.lastName.trim()) problems.lastName = "What's your last name?"
  if (!card.birthdate) {
    problems.birthdate = birthdayUnfinished ? "Finish your birthday: day, month and the full year." : "When's your birthday?"
  }
  if (minor && !card.guardianName.trim()) problems.guardianName = "Who's your parent or guardian?"
  if (minor && !card.guardianMobileUnknown && !canCall(card.guardianMobile)) {
    problems.guardianMobile = card.guardianMobile.trim()
      ? "Check the number. It should look like 0917 123 4567."
      : "Add their number, or tick the box below."
  }
  if (card.mobile.trim() ? !canCall(card.mobile) : !minor) {
    problems.mobile = card.mobile.trim() ? "Check the number. It should look like 0917 123 4567." : "What's your cellphone number?"
  }
  if (card.email.trim() && !isEmail(card.email.trim())) problems.email = "Check the email. It should look like bea@gmail.com."
  if (!card.consent) problems.consent = "We need your okay before we can add you."
  if (minor && !card.guardianConsent) problems.guardianConsent = "Your parent or guardian needs to know."
  return problems
}

/** "I'm new here." What safety and saying hello next week need, and nothing else. */
export function FirstTimer({
  eventId,
  typed,
  askInviter,
  announce,
  busy,
  onSend,
  onStartOver,
  onBeenHere,
}: {
  eventId: string
  typed: Typed
  askInviter: boolean
  announce: boolean
  busy: boolean
  onSend: SendCheckIn
  onStartOver: () => void
  /** They're on file after all. Gets the email to look them up with, if that's how we know. */
  onBeenHere: (query?: string) => void
}) {
  const [blank] = useState(() => blankCard(typed))
  const { value: card, change, clear } = useDraft<Card>(draftKey(eventId), blank)
  const [unfinishedBirthday, setUnfinishedBirthday] = useState(false)
  const [problems, setProblems] = useState<Problems>({})
  const [emailTaken, setEmailTaken] = useState(false)
  const [failure, setFailure] = useState<unknown>(null)
  const [continuing, setContinuing] = useState("")
  const [attempts, setAttempts] = useState(0)
  const ready = useReady()
  const form = useRef<HTMLFormElement>(null)
  const touched = useRef(false)

  // A saved draft has just replaced the blank card. What they typed to get here is newer.
  useEffect(() => {
    if (typed.email) change({ email: typed.email })
    if (typed.mobile) change({ mobile: typed.mobile })
  }, [typed, change])

  useEffect(() => {
    if (!touched.current && card.firstName) setContinuing(card.firstName)
  }, [card.firstName])

  const age = ageOn(card.birthdate)
  const minor = age !== null && treatAsMinor(card.birthdate)
  const tooYoung = age !== null && age < 12

  // Nothing about a small child stays on the phone.
  useEffect(() => {
    if (tooYoung) clear()
  }, [tooYoung, clear])

  useEffect(() => {
    if (attempts === 0) return
    const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid=true]")
    wrong?.focus({ preventScroll: true })
    wrong?.scrollIntoView({ block: "center" })
  }, [attempts])

  function set<K extends keyof Card>(field: K, next: Card[K]) {
    touched.current = true
    change({ [field]: next } as Pick<Card, K>)
    setProblems((now) => ({ ...now, [field]: undefined }))
    if (field === "email") setEmailTaken(false)
  }

  const text = (field: "firstName" | "lastName" | "nickname" | "mobile" | "email" | "invitedBy" | "guardianName" | "guardianMobile") => ({
    value: card[field],
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(field, event.target.value),
  })
  const phone = { type: "tel", inputMode: "tel", placeholder: "0917 123 4567", maxLength: 40 } as const

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy || tooYoung) return
    setFailure(null)
    const found = check(card, unfinishedBirthday)
    setProblems(found)
    if (Object.keys(found).length > 0) {
      setAttempts((count) => count + 1)
      return
    }
    try {
      const isIn = await onSend(
        "/api/attend/register",
        {
          clientId: card.clientId,
          email: card.email.trim(),
          member: {
            first_name: card.firstName,
            last_name: card.lastName,
            nickname: card.nickname,
            birthdate: card.birthdate,
            contact_number: card.mobile,
            emergency_contact_name: minor ? card.guardianName : "",
            emergency_contact_number: minor && !card.guardianMobileUnknown ? card.guardianMobile : "",
          },
          invitedBy: card.invitedBy,
          privacyConsent: card.consent,
          guardianConsent: minor && card.guardianConsent,
        },
        card.firstName.trim(),
      )
      if (isIn) clear()
    } catch (error) {
      if (error instanceof ApiFailure && error.body?.field === "email") {
        const taken = error.status === 409
        setEmailTaken(taken)
        setProblems({ email: taken ? "That email is already on our list." : "Check your email." })
        setAttempts((count) => count + 1)
      } else {
        setFailure(error)
      }
    }
  }

  const missing = Object.values(problems).filter(Boolean).length
  const slip = emailSlip(card.email)

  return (
    <Step title="Welcome! Tell us about yourself." intro="It takes about a minute." announce={announce}>
      {continuing && (
        <div className="mb-5 rounded-xl bg-secondary px-4 py-3 text-[15px]">
          <p>
            We kept what <strong className="break-words font-extrabold">{continuing}</strong> started typing.
          </p>
          <button type="button" onClick={onStartOver} className="link min-h-11">
            Not you? Start over
          </button>
        </div>
      )}
      <form ref={form} onSubmit={submit} noValidate>
        <fieldset disabled={!ready} className="min-w-0 space-y-5">
          <div className="grid gap-5 min-[400px]:grid-cols-2 min-[400px]:gap-3">
            <Field label="First name" error={problems.firstName}>
              <Input {...text("firstName")} autoComplete="given-name" autoCapitalize="words" maxLength={80} />
            </Field>
            <Field label="Last name" error={problems.lastName}>
              <Input {...text("lastName")} autoComplete="family-name" autoCapitalize="words" maxLength={80} />
            </Field>
          </div>
          <Field label="What do people call you?" optional>
            <Input {...text("nickname")} autoComplete="nickname" autoCapitalize="words" maxLength={60} placeholder="Your nickname" />
          </Field>
          <BirthdayField
            value={card.birthdate}
            error={problems.birthdate}
            onChange={(birthdate, unfinished) => {
              setUnfinishedBirthday(unfinished)
              set("birthdate", birthdate)
            }}
          />

          <div aria-live="polite">
            {tooYoung && (
              <div className="rounded-2xl border-2 border-foreground bg-secondary px-4 py-4">
                <p className="title-lg">You&apos;re not 12 yet!</p>
                <p className="mt-1 font-semibold">Find a leader at the door first. They&apos;ll take care of you.</p>
              </div>
            )}
          </div>

          {!tooYoung && (
            <>
              {minor && (
                <fieldset className="panel min-w-0 px-4 pb-4">
                  <legend className="title-md -ml-1.5 px-1.5">Your parent or guardian</legend>
                  <p className="mt-1 text-[15px] text-muted-foreground">So we know who to call in an emergency.</p>
                  <div className="mt-4 space-y-4">
                    <Field label="Their name" error={problems.guardianName}>
                      <Input {...text("guardianName")} autoComplete="off" autoCapitalize="words" maxLength={120} />
                    </Field>
                    {!card.guardianMobileUnknown && (
                      <Field label="Their cellphone number" error={problems.guardianMobile}>
                        <Input {...text("guardianMobile")} {...phone} autoComplete="off" />
                      </Field>
                    )}
                    <CheckRow
                      checked={card.guardianMobileUnknown}
                      onCheckedChange={(unknown) => {
                        set("guardianMobileUnknown", unknown)
                        setProblems((now) => ({ ...now, guardianMobile: undefined }))
                      }}
                    >
                      I don&apos;t know their number right now
                    </CheckRow>
                  </div>
                </fieldset>
              )}
              <Field label="Your cellphone number" optional={minor} error={problems.mobile}>
                <Input {...text("mobile")} {...phone} autoComplete="tel" />
              </Field>
              <div>
                <Field label="Email" optional hint="So we can find you faster next time." error={problems.email}>
                  <Input
                    {...text("email")}
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={254}
                  />
                </Field>
                {slip && (
                  <button type="button" onClick={() => set("email", slip)} className="link min-h-11 break-all text-left text-[15px]">
                    Did you mean {slip}?
                  </button>
                )}
                {emailTaken && (
                  <button type="button" onClick={() => onBeenHere(card.email.trim())} className="link min-h-11 text-left text-[15px]">
                    That&apos;s me, find me
                  </button>
                )}
              </div>
              {askInviter && (
                <Field label="Who invited you?" optional>
                  <Input {...text("invitedBy")} autoComplete="off" autoCapitalize="words" maxLength={120} />
                </Field>
              )}

              <div className="space-y-3">
                <CheckRow checked={card.consent} error={problems.consent} onCheckedChange={(on) => set("consent", on)}>
                  It&apos;s okay for CTJCC Marikina to keep my details, as explained in the{" "}
                  <a href="/privacy" target="_blank" rel="noopener" className="link">
                    privacy policy
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  .
                </CheckRow>
                {minor && (
                  <CheckRow
                    checked={card.guardianConsent}
                    error={problems.guardianConsent}
                    onCheckedChange={(on) => set("guardianConsent", on)}
                  >
                    My parent or guardian knows I&apos;m joining, and it&apos;s okay with them.
                  </CheckRow>
                )}
              </div>

              <div className="space-y-3">
                <SendError failure={failure} />
                {missing > 0 && !failure && (
                  <p role="alert" className="text-[15px] font-bold text-destructive">
                    {missing === 1 ? "One thing still needs fixing." : `${missing} things still need fixing.`}
                  </p>
                )}
                <Button type="submit" size="xl" className="w-full" busy={busy} busyLabel="One moment">
                  I&apos;m here
                </Button>
                <Button variant="ghost" className="w-full" disabled={busy} onClick={() => onBeenHere()}>
                  I&apos;ve been here before
                </Button>
              </div>
            </>
          )}
        </fieldset>
      </form>
    </Step>
  )
}
