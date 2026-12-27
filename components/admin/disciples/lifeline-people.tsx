"use client"

import { useState } from "react"
import Link from "next/link"
import { asPerson, lifelinesOf, personIn, withLifeline, withPerson, type Change } from "@/components/admin/disciples/changes"
import { PickPersonSheet } from "@/components/admin/disciples/pick-person"
import { OrSomeoneNew, SomeoneNew } from "@/components/admin/disciples/someone-new"
import type { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { theNames } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, Chevron, lastHere } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson, DisciplesResponse, Lifeline, LifelineRole } from "@/lib/api-types"

type Save = ReturnType<typeof useLifelines>

/** Add people, one tap each. It stays open: a new Lifeline starts with several. */
export function AddPeople({
  lifeline,
  data,
  save,
  change,
  onClose,
}: {
  lifeline: Lifeline
  data: DisciplesResponse
  save: Save
  change: (apply: Change) => void
  onClose: () => void
}) {
  const [added, setAdded] = useState<DisciplePerson[]>([])
  /** What was in the search box when somebody wasn't in the list. */
  const [typed, setTyped] = useState<string | null>(null)
  const inIt = new Set(lifeline.people.map((person) => person.memberId))
  const lifelineOf = (person: DisciplePerson) => lifelinesOf(data.lifelines, person.memberId).find((one) => one.id !== lifeline.id)
  // Who was in it as this opened isn't listed. Whoever comes in now stays in the list, so it doesn't move under the thumb.
  const [before] = useState(inIt)
  const others = data.people.filter((person) => !before.has(person.memberId))
  const here = added.filter((person) => inIt.has(person.memberId))

  function add(person: DisciplePerson) {
    setAdded([person, ...added.filter((one) => one.memberId !== person.memberId)])
    void save(lifeline, { join: [{ memberId: person.memberId, role: "member" }] })
  }

  if (typed !== null) {
    return (
      <Sheet open onClose={() => setTyped(null)} title="Someone new" description={`They'll be in ${lifeline.name}.`}>
        <SomeoneNew
          lifelineId={lifeline.id}
          typed={typed}
          // On file and in the Lifeline since a moment ago, so there is nothing left to save.
          onAdded={(newcomer) => {
            const person = asPerson(newcomer)
            setTyped(null)
            setAdded([person, ...added])
            change(withPerson(person))
            change(withLifeline(lifeline.id, { join: [{ memberId: person.memberId, role: "member" }] }))
          }}
          onExisting={(memberId) => {
            setTyped(null)
            const person = personIn(data, memberId)
            if (person && !inIt.has(memberId)) add(person)
          }}
          onBack={() => setTyped(null)}
        />
      </Sheet>
    )
  }
  return (
    <PickPersonSheet
      title="Add people"
      description={`To ${lifeline.name}`}
      onClose={onClose}
      people={others}
      suggested={others.filter((person) => !lifelineOf(person))}
      detail={(person) => {
        const other = lifelineOf(person)
        return other ? `In ${other.name}` : lastHere(person.lastSeen, data.today)
      }}
      chosen={inIt}
      onPick={(person) => (inIt.has(person.memberId) ? void save(lifeline, { leave: [person.memberId] }) : add(person))}
      otherwise={(typedSoFar, found) => <OrSomeoneNew typed={typedSoFar} found={found} onNew={() => setTyped(typedSoFar)} />}
      footer={
        <Button size="lg" className="w-full" variant={here.length > 0 ? "default" : "outline"} onClick={onClose}>
          Done
        </Button>
      }
    >
      <p role="status" className="min-h-6 text-[0.9375rem]">
        {here.length > 0 ? (
          <>
            <strong className="font-extrabold">Added: </strong>
            {theNames(here)}
          </>
        ) : (
          "Tap everyone who comes. Someone can be in two."
        )}
      </p>
    </PickPersonSheet>
  )
}

/** What someone does there, what the button says that makes them do it, and what's said once they do. */
const ROLES: Record<LifelineRole, { now: string; make: (name: string) => string; done: (name: string) => string }> = {
  leader: { now: "Leads it", make: (name) => `Make ${name} the leader`, done: (name) => `${name} leads it now` },
  co_leader: { now: "Helps lead it", make: (name) => `Make ${name} a co-leader`, done: (name) => `${name} helps lead it now` },
  member: { now: "Comes to it", make: (name) => `${name} just comes`, done: (name) => `${name} doesn't lead it any more` },
}

/** With somebody's name in it, which can be long. */
const wide = "w-full whitespace-normal [overflow-wrap:anywhere]"

/** One person in it: what they do there, or that they've left. */
export function PersonInLifeline({
  person,
  lifeline,
  lastThere,
  save,
  onClose,
}: {
  person: DisciplePerson
  lifeline: Lifeline
  lastThere: string
  save: Save
  onClose: () => void
}) {
  const name = callName(person)
  const role = lifeline.people.find((one) => one.memberId === person.memberId)?.role ?? "member"
  const led = lifeline.people.some((one) => one.role === "leader" && one.memberId !== person.memberId)
  return (
    <Sheet open onClose={onClose} title={name} description={`${ROLES[role].now}. ${lastThere}.`} size="sm">
      <div className="space-y-2.5">
        {(Object.keys(ROLES) as LifelineRole[])
          .filter((other) => other !== role)
          .map((other) => (
            <Button
              key={other}
              variant="outline"
              className={wide}
              onClick={() => {
                onClose()
                void save(lifeline, { join: [{ memberId: person.memberId, role: other }] }, ROLES[other].done(name))
              }}
            >
              {/* Whoever leads it now goes on leading it. */}
              {other === "leader" && led ? `Make ${name} a leader too` : ROLES[other].make(name)}
            </Button>
          ))}
        <Button
          variant="outline"
          className={wide}
          onClick={() => {
            onClose()
            void save(lifeline, { leave: [person.memberId] }, `${name} is out of ${lifeline.name}`)
          }}
        >
          Take {name} out
        </Button>
        <p className="text-center text-sm text-muted-foreground">The times they came stay on file.</p>
      </div>
      <Link
        href={personHref(person.memberId, `lifeline-${lifeline.id}`)}
        className="-mx-3 mt-4 flex min-h-14 items-center justify-between gap-3 border-t-2 border-foreground px-3 py-2 font-extrabold hover:bg-muted"
      >
        Open their page
        <Chevron />
      </Link>
    </Sheet>
  )
}
