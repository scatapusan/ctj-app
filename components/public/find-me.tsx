"use client"

import { useEffect, useRef, useState } from "react"
import { emailSlip } from "@/components/public/check-in/email-slip"
import { useReady } from "@/components/public/check-in/use-ready"
import { Button } from "@/components/ui/button"
import { Field, FormError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { KnownPerson } from "@/lib/api-types"
import { api, messageOf } from "@/lib/api-client"
import { numberKeys, numberProblem } from "@/lib/mobile"
import type { RetreatCategory } from "@/lib/types"
import { isEmail } from "@/lib/validate"

/** `core` only pre-selects an option on the retreat form. */
export type FoundPerson = KnownPerson & { core: boolean }

/** What's already been answered for a retreat. Never the answers themselves. */
export interface RetreatAnswers {
  category: RetreatCategory | null
  is_core: boolean
  has_baby_photo: boolean
  has_guardian: boolean
}

/** What they looked themselves up with. One of the two is empty. */
export interface Typed {
  email: string
  mobile: string
}

interface FindMeProps {
  eventId?: string
  submitLabel?: string
  /** One person, chosen by them if several share a number. */
  onFound: (person: FoundPerson, answers: RetreatAnswers | null, typed: Typed) => void
  /** They'd like to be added. Gets what they typed, so they don't type it twice. */
  onNew?: (typed: Typed) => void
  newLabel?: string
  /** Offers `onNew` from the start, with this line, to people who've nothing to look up. */
  newHint?: string
  /** What someone new should do, where they can't be added. */
  ifNew?: string
  /** An email or number we already know they use. */
  initialQuery?: string
  /** A leader is looking someone else up, so it isn't about "you". */
  forSomeone?: boolean
}

/**
 * "Email or cellphone number." The one question that finds anyone on file.
 *
 * Someone who isn't found is told plainly and offered another try first: people
 * forget which email they used, and that's how the same person ends up on the
 * list twice.
 */
export function FindMe({
  eventId,
  submitLabel = "Find me",
  onFound,
  onNew,
  newLabel = "I'm new here",
  newHint,
  ifNew,
  initialQuery = "",
  forSomeone = false,
}: FindMeProps) {
  const [query, setQuery] = useState(initialQuery)
  const [busy, setBusy] = useState(false)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [several, setSeveral] = useState<FoundPerson[] | null>(null)
  const [notFound, setNotFound] = useState<string | null>(null)
  const [slip, setSlip] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const ready = useReady()
  // They may have typed before this code arrived, and nothing was listening yet.
  useEffect(() => {
    if (input.current?.value) setQuery(input.current.value)
  }, [])
  // Goes up whenever the question changes, so a slow reply to an old one is dropped.
  const asked = useRef(0)
  useEffect(
    () => () => {
      asked.current++
    },
    [],
  )

  const typed = (): Typed => {
    const text = query.trim()
    const isNumber = numberKeys(text).length > 0 && numberProblem(text) === null
    return { email: isEmail(text.toLowerCase()) ? text.toLowerCase() : "", mobile: isNumber ? text : "" }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setSlip(emailSlip(query))
    const { email, mobile } = typed()
    if (!email && !mobile) {
      setFieldError(query.trim() ? "Check it. It should be an email, or a number like 0917 123 4567." : "Type your email or number.")
      input.current?.focus()
      return
    }
    const turn = ++asked.current
    setBusy(true)
    setFieldError(null)
    setError(null)
    setNotFound(null)
    setSeveral(null)
    try {
      const { people, registration } = await api<{ people: FoundPerson[]; registration: RetreatAnswers | null }>(
        "/api/attend/lookup",
        { method: "POST", body: { query: query.trim(), eventId } },
      )
      if (turn !== asked.current) return
      if (people.length === 1) onFound(people[0], registration, typed())
      else if (people.length > 1) setSeveral(people)
      else setNotFound(query.trim())
    } catch (failure) {
      if (turn === asked.current) setError(messageOf(failure))
    } finally {
      if (turn === asked.current) setBusy(false)
    }
  }

  function edit(text: string) {
    asked.current++
    setBusy(false)
    setError(null)
    setQuery(text)
    setSlip(null)
    setFieldError(null)
    setNotFound(null)
    setSeveral(null)
  }

  async function pick(person: FoundPerson) {
    if (!eventId || person.state === "none") return onFound(person, null, typed())
    // They've already signed up. With several people on one number the first
    // reply leaves their answers out, so ask again for this one.
    if (busy) return
    const turn = ++asked.current
    setBusy(true)
    setError(null)
    try {
      const { registration } = await api<{ registration: RetreatAnswers | null }>("/api/attend/lookup", {
        method: "POST",
        body: { query: query.trim(), eventId, memberId: person.id },
      })
      if (turn === asked.current) onFound(person, registration, typed())
    } catch (failure) {
      if (turn === asked.current) setError(messageOf(failure))
    } finally {
      if (turn === asked.current) setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email or cellphone number" error={fieldError}>
          <Input
            ref={input}
            type="text"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="bea@gmail.com or 0917 123 4567"
            value={query}
            onChange={(event) => edit(event.target.value)}
          />
        </Field>
        {slip && (fieldError || notFound) && (
          <button type="button" onClick={() => edit(slip)} className="link !mt-1 min-h-11 break-all text-left text-[0.9375rem]">
            Did you mean {slip}?
          </button>
        )}
        <FormError>{error}</FormError>
        <Button type="submit" size="lg" className="w-full" busy={busy} busyLabel="Looking" disabled={!ready}>
          {submitLabel}
        </Button>
      </form>

      <div aria-live="polite">
        {several && (
          <div className="space-y-2.5">
            <h2 className="title-lg">{forSomeone ? "Which one are they?" : "Which one is you?"}</h2>
            <p className="text-[0.9375rem] text-muted-foreground">
              {forSomeone ? "They share a number, so ask for their name." : "You share a number, so pick your name."}
            </p>
            <ul className="space-y-2.5">
              {several.map((person) => (
                <li key={person.id}>
                  <Button variant="outline" size="lg" className="w-full justify-start whitespace-normal text-left [overflow-wrap:anywhere]" onClick={() => pick(person)}>
                    {person.firstName} {person.lastInitial}
                  </Button>
                </li>
              ))}
            </ul>
            {onNew && (
              <Button variant="outline" className="!mt-5 w-full" disabled={busy} onClick={() => onNew(typed())}>
                {newLabel}
              </Button>
            )}
          </div>
        )}
        {notFound && (
          <div className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4">
            <h2 className="title-md">We can&apos;t find {forSomeone ? "them" : "you"}</h2>
            <p className="mt-1 break-words text-[0.9375rem]">
              <strong className="font-extrabold">{notFound}</strong> isn&apos;t on our list. {forSomeone ? "They" : "You"} may have used
              another email or number before, or a parent&apos;s. Try that too.
            </p>
            {ifNew && <p className="mt-2.5 font-bold">{ifNew}</p>}
            {onNew && (
              <Button variant="outline" className="mt-3.5 w-full" onClick={() => onNew(typed())}>
                {newLabel}
              </Button>
            )}
          </div>
        )}
      </div>

      {ifNew && !notFound && <p className="text-[0.9375rem] text-muted-foreground">{ifNew}</p>}

      {onNew && newHint && !several && !notFound && (
        <div className="border-t-2 border-dashed border-border pt-5">
          <p className="text-[0.9375rem] font-semibold">{newHint}</p>
          <Button variant="outline" size="lg" className="mt-3 w-full" disabled={busy || !ready} onClick={() => onNew(typed())}>
            {newLabel}
          </Button>
        </div>
      )}
    </div>
  )
}
