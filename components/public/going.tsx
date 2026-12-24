"use client"

import { useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Pass } from "@/components/brand/pass"
import { FindMe } from "@/components/public/find-me"
import { Button } from "@/components/ui/button"
import { CheckRow } from "@/components/ui/checkbox"
import { FormError } from "@/components/ui/field"
import { Sheet } from "@/components/ui/sheet"
import { api, messageOf } from "@/lib/api-client"
import type { KnownPerson } from "@/lib/api-types"
import { whenShort } from "@/lib/event-texts"
import { daysBetween } from "@/lib/manila"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"

const HEADING = "going-heading"
const passId = (memberId: string) => `pass-${memberId}`

/**
 * "Pupunta ako." Leaders learn how many to cook for, and the person gets their
 * pass early: dashed, waiting for its stamp.
 *
 * Changing your mind is one quiet tap, with no "are you sure" and no reason
 * asked. Nobody is told, and it never counts as anything.
 */
export function Going({
  event,
  today,
  poster,
  howMany,
  remembered,
  leaderPhone,
  ask = false,
}: {
  event: PublicEvent
  today: string
  /** The event itself, until there's a pass to show in its place. */
  poster: React.ReactNode
  /** How many have said so, once it's enough to mention. */
  howMany: number | null
  /** The people this phone remembers, and whether they've said so already. */
  remembered: KnownPerson[]
  /** A leader is signed in here, so this isn't one person's own phone. */
  leaderPhone: boolean
  /** They tapped "Pupunta ako" on the front page, so go straight to who they are. */
  ask?: boolean
}) {
  const [people, setPeople] = useState(remembered)
  const [sending, setSending] = useState<string | null>(null)
  const [asking, setAsking] = useState(ask && remembered.length === 0)
  const going = people.filter((person) => person.state !== "none")
  const undecided = people.filter((person) => person.state === "none")

  // The button they tapped is gone afterwards, so take them to what replaced it.
  const goTo = useRef<string | null>(null)
  const arrive = () => {
    const place = goTo.current ? document.getElementById(goTo.current) : null
    goTo.current = null
    return place
  }

  async function say(person: KnownPerson, yes: boolean, remember = false) {
    await api("/api/attend/going", {
      method: "POST",
      body: { eventId: event.id, memberIds: [person.id], going: yes, remember },
    })
    const now: KnownPerson = { ...person, state: yes ? "registered" : "none" }
    goTo.current = yes ? passId(person.id) : HEADING
    // On the page right away, so there's something to go to.
    flushSync(() =>
      setPeople((list) =>
        list.some((one) => one.id === person.id) ? list.map((one) => (one.id === person.id ? now : one)) : [...list, now],
      ),
    )
  }

  async function tap(person: KnownPerson, yes: boolean) {
    if (sending) return
    setSending(person.id)
    try {
      await say(person, yes)
      arrive()?.focus()
      if (!yes) toast.success(`Sige, tinanggal na namin si ${person.firstName} sa list.`)
    } catch (failure) {
      toast.error(messageOf(failure))
    } finally {
      setSending(null)
    }
  }

  const when = whenShort(event.day)
  const tomorrow = daysBetween(today, event.day) === 1
  return (
    <div className="space-y-5">
      <div>
        <h1 id={HEADING} tabIndex={-1} className="title-xl outline-none">
          {going.length > 0 ? `Kita-kits ${tomorrow ? "bukas" : `sa ${when}`}!` : tomorrow ? "Bukas pa 'to." : `Sa ${when} pa 'to.`}
        </h1>
        <p className="mt-2 text-muted-foreground">
          {going.length > 0
            ? "I-save mo sa calendar para hindi makalimutan."
            : `${howMany ? `${howMany} na ang pupunta. ` : ""}Sabihin mo na kung pupunta ka, para mapaghandaan ka namin.`}
        </p>
      </div>

      {going.length === 0 ? (
        poster
      ) : (
        <ul className="space-y-5">
          {going.map((person) => (
            <li key={person.id} id={passId(person.id)} tabIndex={-1} className="outline-none">
              <Pass
                eventId={event.id}
                eventName={event.name}
                day={event.day}
                firstName={`${person.firstName} ${person.lastInitial}`.trim()}
                state="registered"
                starts={event.startTime}
                note="Tatatakan 'to pagdating mo."
              />
              <Button
                variant="ghost"
                size="sm"
                className="mt-1 w-full"
                busy={sending === person.id}
                busyLabel="Sandali lang"
                onClick={() => tap(person, false)}
              >
                Hindi na pala makakapunta
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-3">
        {undecided.length > 0 && (
          <h2 className="title-lg">
            {undecided.length === 1 ? `Pupunta ka ba, ${undecided[0].firstName}?` : "Sino ang pupunta?"}
          </h2>
        )}
        {undecided.map((person) => (
          <Button
            key={person.id}
            size="xl"
            className="whitespace-normal"
            busy={sending === person.id}
            busyLabel="Sandali lang"
            onClick={() => tap(person, true)}
          >
            {undecided.length === 1 ? "Pupunta ako" : `Pupunta si ${person.firstName}`}
          </Button>
        ))}
        {people.length === 0 ? (
          <Button size="xl" onClick={() => setAsking(true)}>
            Pupunta ako
          </Button>
        ) : (
          <Button variant="outline" size="lg" onClick={() => setAsking(true)}>
            {undecided.length === 1 && going.length === 0 ? `Hindi ako si ${undecided[0].firstName}` : "May kasama pa akong pupunta"}
          </Button>
        )}
      </div>

      <Ask
        open={asking}
        onClose={() => setAsking(false)}
        eventId={event.id}
        leaderPhone={leaderPhone}
        onYes={say}
        focusAfter={arrive}
      />
    </div>
  )
}

/** Who's coming, when this phone doesn't know. */
function Ask({
  open,
  onClose,
  eventId,
  leaderPhone,
  onYes,
  focusAfter,
}: {
  open: boolean
  onClose: () => void
  eventId: string
  leaderPhone: boolean
  onYes: (person: KnownPerson, yes: true, remember: boolean) => Promise<void>
  focusAfter: () => HTMLElement | null
}) {
  const [person, setPerson] = useState<KnownPerson | null>(null)
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function close() {
    onClose()
    setPerson(null)
    setRemember(false)
    setError(null)
  }

  async function yes() {
    if (!person || busy) return
    setBusy(true)
    setError(null)
    try {
      await onYes(person, true, remember)
      close()
    } catch (failure) {
      setError(messageOf(failure))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={close} title={person ? "Ikaw ba 'to?" : "Sino ka?"} size="sm" focusAfter={focusAfter}>
      {person ? (
        <div className="space-y-4">
          <p className="break-words text-[2.25rem] font-black leading-none tracking-[-0.03em]">
            {person.firstName} {person.lastInitial}
          </p>
          {!leaderPhone && (
            <CheckRow checked={remember} onCheckedChange={setRemember}>
              Tandaan ako sa phone na &apos;to, para one tap na lang next time
            </CheckRow>
          )}
          <FormError>{error}</FormError>
          <div className="grid gap-2.5">
            <Button size="lg" busy={busy} busyLabel="Sandali lang" onClick={yes}>
              Oo, pupunta ako
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => setPerson(null)}>
              Hindi ako &apos;to
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <FindMe eventId={eventId} onFound={setPerson} />
          <p className="text-[15px] text-muted-foreground">Unang beses mo? Hindi na kailangang mag-sign up. Punta ka lang.</p>
        </div>
      )}
    </Sheet>
  )
}
