"use client"

import { useEffect, useRef, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { disciplerOf, linksOf, personIn } from "@/components/admin/disciples/changes"
import { ChooseDiscipler } from "@/components/admin/disciples/choose"
import { PickPersonSheet } from "@/components/admin/disciples/pick-person"
import { keyOf, type Seen } from "@/components/admin/disciples/sort-names"
import type { Undo as TakeBack, useLinks } from "@/components/admin/disciples/use-links"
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

/** What it says when it was nobody. The name is off the profile, and they can write another. */
export const REMOVED = "Name removed"

type Pair = ReturnType<typeof pairOf>

const linkOf = ({ links }: DisciplesResponse, { discipler, disciple }: Pair) =>
  links.find((link) => link.disciplerId === discipler.memberId && link.discipleId === disciple.memberId)

/** What an answer came to, as it is now: another leader may have changed it since. */
function asItIsNow(data: DisciplesResponse, pair: Pair) {
  const link = linkOf(data, pair) ?? linksOf(data, pair.disciple.memberId).find(({ kind }) => kind === "disciple")
  const discipler = link && personIn(data, link.disciplerId)
  return discipler ? { discipler, hoping: link.kind === "prospect" } : null
}

/** What a leader says about a name: who it is, or that it's nobody. And the way back. */
export function useAnswer(name: WrittenName, links: Links) {
  const [connected, setConnected] = useState<{ pair: Pair; undo: TakeBack } | null>(null)
  const [removed, setRemoved] = useState<{ undo: TakeBack } | null>(null)
  /** Its first answer. After Undo it's where Undo was, so the cursor goes there. */
  const first = useRef<HTMLButtonElement>(null)
  const undone = useRef(false)
  useEffect(() => {
    if (undone.current && document.activeElement === document.body) first.current?.focus({ preventScroll: true })
    undone.current = false
  }, [connected, removed])

  const nobody = () => void links.forget([name], { onShown: (undo) => setRemoved(undo && { undo }) })
  function undo() {
    undone.current = true
    void connected?.undo()
    void removed?.undo()
  }
  async function connect(person: DisciplePerson) {
    const pair = pairOf(name, person)
    let stands = true
    const saved = await (name.as === "prospect" ? links.hope : links.give)(pair.discipler, pair.disciple, {
      onShown: (undo) => {
        stands = undo !== null
        setConnected(undo && { pair, undo })
      },
    })
    // Somebody that a name on a list doesn't fit: the connection by itself wouldn't answer it, and it would go on asking.
    const answered = name.as === "discipler" || name.people.some(({ memberId }) => memberId === person.memberId)
    if (saved && stands && !answered) nobody()
  }
  return { pair: connected?.pair, connect, nobody, undo: connected || removed ? undo : undefined, first }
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

/** The other answers. They're for when Yes isn't right, and don't compete with it. */
export function Quiet({ children, ...props }: { "aria-label": string; "aria-haspopup"?: "dialog"; onClick: () => void; children: string }) {
  return (
    <button type="button" className="min-h-11 text-sm font-bold underline underline-offset-4 hover:text-accent" {...props}>
      {children}
    </button>
  )
}

/** Someone who would be the disciple of whoever is at the top of the list. */
function OneName({ name, open, data, links }: { name: WrittenName; open: boolean; data: DisciplesResponse; links: Links }) {
  const { memberId: me } = useConsole()
  const { pair, connect, nobody, undo, first } = useAnswer(name, links)
  const [searching, setSearching] = useState(false)
  const { writer, typed, as } = name
  // Answered from the tap on. A name on a list may only close once the server has heard who it is.
  const asking = open && !(pair && linkOf(data, pair))
  const suggested = pairOf(name, name.people[0])
  const { disciple } = !asking && pair ? pair : suggested
  const called = callName(disciple)
  const wrote = `${as === "discipler" ? "Wrote" : writer.memberId === me ? "You wrote" : `${callName(writer)} wrote`} "${typed}"`
  const no = as !== "discipler" ? "Not anymore" : suggested.discipler.memberId === me ? "Not me" : "Nobody"
  const now = asking ? null : asItIsNow(data, { discipler: suggested.discipler, disciple })
  return (
    // With very big letters it takes a line for the name and one for the button.
    <li className="flex flex-wrap items-center gap-x-3 px-3.5 pb-1 pt-2.5">
      <PersonAvatar name={`${called} ${disciple.lastName}`} photoUrl={disciple.photoUrl} seed={disciple.memberId} className="self-start" />
      <div className="min-w-[min(8rem,100%)] flex-1 self-start">
        <PersonName person={disciple} className="block break-words text-[1.0625rem]" />
        <p className="break-words text-sm leading-snug text-muted-foreground">
          {wrote}
          {as === "prospect" && writer.memberId !== me && ", hoping to disciple them"}
        </p>
      </div>
      {asking ? (
        // Not the same button as Undo, which comes up in its place: people tap twice to be sure.
        <Button key="yes" ref={first} size="sm" onClick={() => void connect(name.people[0])} aria-label={`Yes, connect ${called}`}>
          Yes
        </Button>
      ) : (
        undo && <Undo key="undo" label={`Undo: ${called}`} onClick={undo} />
      )}
      <div className="-mt-1 ml-auto flex min-h-11 w-[calc(100%-3.5rem)] flex-wrap items-center gap-x-5">
        {asking ? (
          <>
            <Quiet aria-label={`Someone else, not ${callName(as === "discipler" ? suggested.discipler : disciple)}: ${called}`} aria-haspopup="dialog" onClick={() => setSearching(true)}>
              Someone else
            </Quiet>
            <Quiet aria-label={`${no}: ${called}`} onClick={nobody}>
              {no}
            </Quiet>
          </>
        ) : (
          <p role="status" className="text-sm font-bold">
            {!now ? REMOVED : now.discipler.memberId === suggested.discipler.memberId ? "Connected" : `${does(now, me)} them`}
          </p>
        )}
      </div>
      {searching && <SomeoneElse name={name} data={data} onPick={(person) => void connect(person)} onClose={() => setSearching(false)} />}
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
  const { pair, connect, nobody, undo, first } = useAnswer(name, links)
  const [searching, setSearching] = useState(false)
  const asking = open && !(pair && linkOf(data, pair))
  const fits = name.people.map((person) => pairOf(name, person))
  const answer = pair ?? fits.find((one) => linkOf(data, one)) ?? fits[0]
  const now = asking ? null : asItIsNow(data, answer)
  return (
    <li className={cn("rounded-xl border-2 border-foreground bg-card p-3.5", asking && "border-dashed")}>
      <p className="break-words text-[0.9375rem]">
        <strong className="font-extrabold">{callName(name.writer)}</strong> <Wrote name={name} />
      </p>
      {asking ? (
        <>
          <ul className="mt-2.5 space-y-2">
            {name.people.slice(0, 3).map((person, i) => (
              <li key={person.memberId}>
                <button ref={i === 0 ? first : undefined} type="button" onClick={() => void connect(person)} className="block w-full rounded-xl border-2 border-border px-3 py-2 hover:border-foreground">
                  <PersonLine person={person} detail={whoTheyAre(data, name, person)} end={<Chevron />} />
                </button>
              </li>
            ))}
          </ul>
          <div className="-mb-2 mt-1 flex flex-wrap gap-x-5">
            <Quiet aria-label={`Someone else: ${callName(name.writer)}`} aria-haspopup="dialog" onClick={() => setSearching(true)}>
              Someone else
            </Quiet>
            <Quiet aria-label={`Nobody: ${callName(name.writer)}`} onClick={nobody}>
              Nobody
            </Quiet>
          </div>
        </>
      ) : (
        <Done onUndo={undo}>{now ? `${does(now, me)} ${callName(answer.disciple)}` : REMOVED}</Done>
      )}
      {searching && <SomeoneElse name={name} data={data} onPick={(person) => void connect(person)} onClose={() => setSearching(false)} />}
    </li>
  )
}

/** 'You disciple', 'Hannah hopes to disciple'. */
function does({ discipler, hoping }: NonNullable<ReturnType<typeof asItIsNow>>, me: string): string {
  const mine = discipler.memberId === me
  return `${mine ? "You" : callName(discipler)} ${hoping ? `${mine ? "hope" : "hopes"} to disciple` : mine ? "disciple" : "disciples"}`
}

/** The button that was tapped is gone, and this one is where it was. The cursor goes along. */
export function Undo({ label, onClick }: { label?: string; onClick: () => void }) {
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
