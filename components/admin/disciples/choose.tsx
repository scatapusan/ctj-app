"use client"

import { disciplerOf, soonestFirst, walkingWith } from "@/components/admin/disciples/changes"
import { PickPersonSheet } from "@/components/admin/disciples/pick-person"
import { byName, theNames, whoLeads } from "@/components/admin/disciples/words"
import { useConsole } from "@/components/admin/console"
import { callName, Chevron } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson, DisciplesResponse, Lifeline } from "@/lib/api-types"
import { meetsWhen } from "@/lib/discipling-rules"
import { matchName } from "@/lib/name-match"

/** Choose who disciples someone, or who leads. Whoever does it already comes first, and a search finds anyone. */
export function ChooseDiscipler({
  data,
  title,
  leaving,
  wrote,
  children,
  onPick,
  onClose,
}: {
  data: DisciplesResponse
  title: string
  /** Who it can't be. */
  leaving: DisciplePerson[]
  /** A name somebody typed. Whoever on file it fits comes first. */
  wrote?: string | null
  /** Before the search. */
  children?: React.ReactNode
  onPick: (person: DisciplePerson) => void
  onClose: () => void
}) {
  const { memberId } = useConsole()
  const people = data.people.filter((person) => !leaving.some((one) => one.memberId === person.memberId))
  const theirs = (person: DisciplePerson) => walkingWith(data, person.memberId)
  const likely = matchName(wrote ?? "", people).people.slice(0, 3)
  const me = people.filter((person) => person.memberId === memberId)
  const others = people.filter((person) => person.core || theirs(person).length > 0).sort(byName)
  return (
    <PickPersonSheet
      title={title}
      people={people}
      suggested={[...new Set([...likely, ...me, ...others])]}
      detail={(person) => {
        const you = person.memberId === memberId ? "You. " : ""
        return you + (theirs(person).length > 0 ? `Disciples ${theNames(theirs(person))}` : "No disciples yet")
      }}
      onPick={onPick}
      onClose={onClose}
    >
      {children}
    </PickPersonSheet>
  )
}

/** Choose a discipler for this person. If they have one, it says who, and offers nobody. */
export function DisciplerFor({
  data,
  person,
  onPick,
  onNobody,
  onClose,
}: {
  data: DisciplesResponse
  person: DisciplePerson
  onPick: (discipler: DisciplePerson) => void
  /** Given who it was until now. */
  onNobody?: (before: DisciplePerson) => void
  onClose: () => void
}) {
  const now = disciplerOf(data, person.memberId)
  return (
    <ChooseDiscipler
      data={data}
      title={`Who will disciple ${callName(person)}?`}
      leaving={now ? [person, now] : [person]}
      wrote={person.wrote.discipler}
      onPick={onPick}
      onClose={onClose}
    >
      {now && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-secondary py-1 pl-3.5 pr-1.5">
          <p className="min-w-0 text-[15px]">
            Now: <strong className="font-extrabold">{`${now.firstName} ${now.lastName}`}</strong>
          </p>
          {onNobody && (
            <Button variant="ghost" size="sm" className="shrink-0 px-3 underline underline-offset-4" onClick={() => onNobody(now)}>
              Nobody for now
            </Button>
          )}
        </div>
      )}
    </ChooseDiscipler>
  )
}

/** Choose a Lifeline to put someone in. */
export function LifelineFor({
  data,
  person,
  onPick,
  onStart,
  onClose,
}: {
  data: DisciplesResponse
  person: DisciplePerson
  onPick: (lifeline: Lifeline) => void
  /** To the place where a Lifeline is started. */
  onStart: () => void
  onClose: () => void
}) {
  const all = data.lifelines.filter((lifeline) => lifeline.active).sort(soonestFirst(data.today))
  const open = all.filter((lifeline) => !lifeline.people.some((one) => one.memberId === person.memberId))
  return (
    <Sheet open onClose={onClose} title={`Which Lifeline for ${callName(person)}?`} size="sm">
      {open.length > 0 ? (
        <ul className="space-y-2">
          {open.map((lifeline) => (
            <li key={lifeline.id}>
              <button
                type="button"
                onClick={() => onPick(lifeline)}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-border bg-card px-3.5 py-3 text-left hover:border-foreground"
              >
                <span className="min-w-0 flex-1">
                  <span className="title-md line-clamp-2 break-words">{lifeline.name}</span>
                  <span className="block text-[15px] leading-snug text-muted-foreground">
                    {[meetsWhen(lifeline), lifeline.place].filter(Boolean).join(", ") || "No set day"}
                  </span>
                  <span className="block text-[15px] font-bold leading-snug">{whoLeads(lifeline, data)}</span>
                </span>
                <Chevron />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-4">
          <p>{all.length > 0 ? `${callName(person)} is in every Lifeline already.` : "There's no Lifeline yet."}</p>
          <Button variant="outline" onClick={onStart}>
            Start a Lifeline
          </Button>
        </div>
      )}
    </Sheet>
  )
}
