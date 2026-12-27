"use client"

import { useDeferredValue, useMemo, useState } from "react"
import { Tick } from "@/components/admin/door/door-row"
import { Chevron, PersonLine } from "@/components/admin/person-line"
import { SearchField } from "@/components/ui/search-field"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson } from "@/lib/api-types"
import { searchPeople } from "@/lib/search"
import { cn } from "@/lib/utils"

/** Enough to look through. For anyone else, a few letters are quicker. */
const AT_FIRST = 20

interface PickPersonProps {
  /** Everyone who can be chosen. */
  people: DisciplePerson[]
  /** Who to show before anything is typed. Leave out for everyone. */
  suggested?: DisciplePerson[]
  detail: (person: DisciplePerson) => React.ReactNode
  onPick: (person: DisciplePerson) => void
  /** For choosing several: who has been. They stay where they are, and a second tap takes them out again. */
  chosen?: Set<string>
  /** Under the list, and in place of it when nobody fits. */
  otherwise?: (typed: string, found: number) => React.ReactNode
}

/** Choose one person by searching everyone. */
export function PickPerson({ people, suggested = people, detail, onPick, chosen, otherwise }: PickPersonProps) {
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search).trim()
  const found = useMemo(() => (query ? searchPeople(people, query) : suggested), [people, suggested, query])
  const shown = query ? found : found.slice(0, AT_FIRST)
  return (
    <div className="space-y-3">
      <SearchField label="Search everyone" value={search} onValueChange={setSearch} />
      <p role="status" className="sr-only">
        {query && (found.length === 1 ? "1 person found" : `${found.length} people found`)}
      </p>
      {query && found.length === 0 && !otherwise && <NobodyCalled typed={query} />}
      {shown.length > 0 && (
        <ul className="panel divide-y-2 divide-muted overflow-hidden">
          {shown.map((person) => (
            <li key={person.memberId}>
              <button
                type="button"
                aria-pressed={chosen?.has(person.memberId)}
                onClick={() => {
                  onPick(person)
                  // Where several can be added, the next one is somebody else.
                  setSearch("")
                }}
                className="block w-full px-3.5 py-2.5 -outline-offset-4 hover:bg-secondary"
              >
                <PersonLine person={person} detail={detail(person)} end={chosen ? <Mark on={chosen.has(person.memberId)} /> : <Chevron />} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!query && people.length > shown.length && <p className="px-1 text-[0.9375rem] text-muted-foreground">Someone else? Type a few letters of their name.</p>}
      {otherwise?.(query, found.length)}
    </div>
  )
}

/** Dashed until they're chosen, then solid with a tick. */
function Mark({ on }: { on: boolean }) {
  return (
    <span aria-hidden="true" className={cn("grid size-8 shrink-0 place-items-center rounded-full border-2 border-foreground", on ? "bg-foreground text-primary" : "border-dashed")}>
      {on ? (
        <Tick className="size-4" />
      ) : (
        <svg viewBox="0 0 16 16" className="size-3.5">
          <path d="M8 2.5v11M2.5 8h11" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      )}
    </span>
  )
}

export function NobodyCalled({ typed, children }: { typed: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border-2 border-dashed border-border px-4 py-5 text-center">
      <p className="title-md break-words">Nobody called &quot;{typed}&quot;</p>
      <p className="mt-1 text-[0.9375rem] text-muted-foreground">
        {children ?? "Try their nickname, or fewer letters. People go on file the first time they check in at an event or come to a Lifeline."}
      </p>
    </div>
  )
}

/** The same, in a sheet of its own. */
export function PickPersonSheet({
  title,
  description,
  footer,
  onClose,
  children,
  ...props
}: PickPersonProps & {
  title: string
  description?: string
  footer?: React.ReactNode
  onClose: () => void
  /** Before the search. */
  children?: React.ReactNode
}) {
  return (
    <Sheet open onClose={onClose} title={title} description={description} footer={footer}>
      {children && <div className="mb-4">{children}</div>}
      <PickPerson {...props} />
    </Sheet>
  )
}
