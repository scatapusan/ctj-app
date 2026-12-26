"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { disciplerOf } from "@/components/admin/disciples/changes"
import { ChooseDiscipler } from "@/components/admin/disciples/choose"
import { PickPersonSheet } from "@/components/admin/disciples/pick-person"
import { keyOf, type Seen } from "@/components/admin/disciples/sort-names"
import type { useLinks } from "@/components/admin/disciples/use-links"
import { pairOf, type WrittenName } from "@/components/admin/disciples/written-names"
import { callName, Chevron, lastHere, PersonLine, PersonName } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { cn } from "@/lib/utils"

type Links = ReturnType<typeof useLinks>

/** 'wrote "Ate Hannah" as their discipler.' */
export function Wrote({ name: { typed, as } }: { name: WrittenName }) {
  const what = { discipler: "as their discipler", "lifeline leader": "as their Lifeline leader", disciple: "as a disciple", prospect: "as someone they hope to disciple" }[as]
  return (
    <>
      wrote &quot;{typed}&quot; {what}.
    </>
  )
}

/** Connect a name to a person, and what that comes to. */
function useConnect(name: WrittenName, links: Links) {
  const [chosen, setChosen] = useState<DisciplePerson | null>(null)
  const pair = chosen && pairOf(name, chosen)
  return {
    pair,
    connect(person: DisciplePerson) {
      setChosen(person)
      const { discipler, disciple } = pairOf(name, person)
      void (name.as === "prospect" ? links.hope(discipler, disciple, { quietly: true }) : links.give(discipler, disciple, { quietly: true }))
    },
    undo: pair ? () => void links.end(pair.discipler.memberId, pair.disciple, "", { quietly: true }) : undefined,
  }
}

export function NameRows({ names, data, links }: { names: Seen; data: DisciplesResponse; links: Links }) {
  return (
    <ul className="divide-y-2 divide-muted">
      {names.map(({ item, open }) => (
        <OneName key={keyOf(item)} name={item} open={open} data={data} links={links} />
      ))}
    </ul>
  )
}

/** Someone who would be the disciple of whoever is at the top of the list. */
function OneName({ name, open, data, links }: { name: WrittenName; open: boolean; data: DisciplesResponse; links: Links }) {
  const { memberId: me } = useConsole()
  const { pair, connect, undo } = useConnect(name, links)
  const [searching, setSearching] = useState(false)
  const { writer, typed, as } = name
  const suggested = pairOf(name, name.people[0])
  const { disciple } = !open && pair ? pair : suggested
  const called = callName(disciple)
  const wrote = `${as === "discipler" ? "Wrote" : writer.memberId === me ? "You wrote" : `${callName(writer)} wrote`} "${typed}"`
  const elsewhere = !open && pair && pair.discipler.memberId !== suggested.discipler.memberId ? pair.discipler : null
  return (
    <li className="flex items-center gap-3 px-3.5 py-2.5">
      <PersonAvatar name={`${called} ${disciple.lastName}`} photoUrl={disciple.photoUrl} seed={disciple.memberId} className="self-start" />
      <div className="min-w-0 flex-1">
        <PersonName person={disciple} className="block break-words text-[17px]" />
        <p className="break-words text-sm leading-snug text-muted-foreground">
          {wrote}
          {as === "prospect" && writer.memberId !== me && ", hoping to disciple them"}
        </p>
        {open ? (
          <button
            type="button"
            onClick={() => setSearching(true)}
            aria-haspopup="dialog"
            aria-label={`Someone else, not ${callName(as === "discipler" ? suggested.discipler : disciple)}: ${called}`}
            className="-mb-2 -mt-1 min-h-11 text-sm font-bold underline underline-offset-4 hover:text-accent"
          >
            Someone else
          </button>
        ) : (
          <p role="status" className="-mb-2 -mt-1 flex min-h-11 items-center text-sm font-bold">
            {elsewhere ? `${elsewhere.memberId === me ? "You disciple" : `${callName(elsewhere)} disciples`} them` : "Connected"}
          </p>
        )}
      </div>
      {open ? (
        // Not the same button as Undo, which comes up in its place: people tap twice to be sure.
        <Button key="yes" size="sm" onClick={() => connect(name.people[0])} aria-label={`Yes, connect ${called}`}>
          Yes
        </Button>
      ) : (
        undo && <Undo key="undo" label={`Undo: ${called}`} onClick={undo} />
      )}
      {searching && <SomeoneElse name={name} data={data} onPick={connect} onClose={() => setSearching(false)} />}
    </li>
  )
}

/** Find who was really meant. */
function SomeoneElse({ name, data, onPick, onClose }: { name: WrittenName; data: DisciplesResponse; onPick: (person: DisciplePerson) => void; onClose: () => void }) {
  const { writer, as, typed } = name
  function pick(person: DisciplePerson) {
    onClose()
    onPick(person)
  }
  if (as === "discipler") return <ChooseDiscipler data={data} title={`Who disciples ${callName(writer)}?`} leaving={[writer]} onPick={pick} onClose={onClose} />
  return (
    <PickPersonSheet
      title={`Who is "${typed}"?`}
      people={data.people.filter((person) => person !== writer)}
      detail={(person) => whoTheyAre(data, name, person)}
      onPick={pick}
      onClose={onClose}
    />
  )
}

/** What helps to tell whether it's them: who disciples them already, or when they were last here. */
function whoTheyAre(data: DisciplesResponse, { as }: WrittenName, person: DisciplePerson): string {
  const discipler = as === "discipler" ? null : disciplerOf(data, person.memberId)
  return discipler ? `${callName(discipler)} disciples them` : lastHere(person.lastSeen, data.today)
}

/** A name that fits more than one person, or only nearly fits. Tapping a face answers it. */
export function WhichOne({ name, open, data, links }: { name: WrittenName; open: boolean; data: DisciplesResponse; links: Links }) {
  const { memberId: me } = useConsole()
  const { pair, connect, undo } = useConnect(name, links)
  const [searching, setSearching] = useState(false)
  return (
    <li className={cn("rounded-xl border-2 border-foreground bg-card p-3.5", open && "border-dashed")}>
      <p className="break-words text-[15px]">
        <strong className="font-extrabold">{callName(name.writer)}</strong> <Wrote name={name} />
      </p>
      {open ? (
        <>
          <ul className="mt-2.5 space-y-2">
            {name.people.slice(0, 3).map((person) => (
              <li key={person.memberId}>
                <button type="button" onClick={() => connect(person)} className="block w-full rounded-xl border-2 border-border px-3 py-2 hover:border-foreground">
                  <PersonLine person={person} detail={whoTheyAre(data, name, person)} end={<Chevron />} />
                </button>
              </li>
            ))}
          </ul>
          <Button size="sm" variant="ghost" className="-ml-2 mt-1 px-2 underline underline-offset-4" onClick={() => setSearching(true)} aria-haspopup="dialog">
            Someone else
          </Button>
        </>
      ) : (
        <Done onUndo={undo}>
          {pair
            ? `${pair.discipler.memberId === me ? "You" : callName(pair.discipler)} ${verb(name.as === "prospect", pair.discipler.memberId === me)} ${callName(pair.disciple)}`
            : "Connected"}
        </Done>
      )}
      {searching && <SomeoneElse name={name} data={data} onPick={connect} onClose={() => setSearching(false)} />}
    </li>
  )
}

const verb = (hoping: boolean, me: boolean) => (hoping ? `${me ? "hope" : "hopes"} to disciple` : me ? "disciple" : "disciples")

/** The button that was tapped is gone, and this one is where it was. The cursor goes along. */
function Undo({ label, onClick }: { label?: string; onClick: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true })
  }, [])
  return (
    <Button ref={button} variant="link" size="sm" className="shrink-0 px-1" onClick={onClick} aria-label={label}>
      Undo
    </Button>
  )
}

/** What a tap did, in the place where the question was. */
export function Done({ children, onUndo }: { children: React.ReactNode; onUndo?: () => void }) {
  return (
    <div className="mt-1.5 flex min-h-11 items-center justify-between gap-3">
      <p role="status" className="title-md min-w-0 break-words">
        {children}
      </p>
      {onUndo && <Undo onClick={onUndo} />}
    </div>
  )
}
