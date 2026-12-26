"use client"

import { useState } from "react"
import Link from "next/link"
import { lifelinesOf, personIn, withLifeline, withPerson, type Change } from "@/components/admin/disciples/changes"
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
          onAdded={(person) => {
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
      <p role="status" className="min-h-6 text-[15px]">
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

const DOES: Record<LifelineRole, { label: string; said: (name: string) => string }> = {
  leader: { label: "Leads it", said: (name) => `${name} leads it now` },
  co_leader: { label: "Helps lead it", said: (name) => `${name} helps lead it now` },
  member: { label: "Comes to it", said: (name) => `${name} doesn't lead it any more` },
}

const row = "flex min-h-14 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left font-extrabold hover:bg-muted"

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
  return (
    <Sheet open onClose={onClose} title={name} description={`${DOES[role].label}. ${lastThere}.`} size="sm">
      <ul className="-mx-3">
        {(Object.keys(DOES) as LifelineRole[])
          .filter((other) => other !== role)
          .map((other) => (
            <li key={other}>
              <button
                type="button"
                className={row}
                onClick={() => {
                  onClose()
                  void save(lifeline, { join: [{ memberId: person.memberId, role: other }] }, DOES[other].said(name))
                }}
              >
                {DOES[other].label}
              </button>
            </li>
          ))}
        <li>
          <button
            type="button"
            className={row}
            onClick={() => {
              onClose()
              void save(lifeline, { leave: [person.memberId] }, `${name} is out of ${lifeline.name}`)
            }}
          >
            <span>
              Take them out
              <span className="block text-sm font-medium text-muted-foreground">The times they came stay on file</span>
            </span>
          </button>
        </li>
        <li className="mt-1 border-t-2 border-foreground pt-1">
          <Link href={personHref(person.memberId, `lifeline-${lifeline.id}`)} className={row}>
            Open their page
            <Chevron />
          </Link>
        </li>
      </ul>
    </Sheet>
  )
}
