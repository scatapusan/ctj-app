"use client"

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { disciplerOf, lifelinesOf, walkingWith } from "@/components/admin/disciples/changes"
import { DisciplerFor, LifelineFor } from "@/components/admin/disciples/choose"
import { NamesPanel } from "@/components/admin/disciples/names-people-wrote"
import { useFocusAfter } from "@/components/admin/disciples/use-focus-after"
import type { useLifelines } from "@/components/admin/disciples/use-lifelines"
import type { useLinks } from "@/components/admin/disciples/use-links"
import { theNames } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, Chevron, lastHere, PersonLine } from "@/components/admin/person-line"
import { replaceInAddress } from "@/components/admin/use-opened"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Empty } from "@/components/ui/empty"
import { SearchField } from "@/components/ui/search-field"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { searchPeople } from "@/lib/search"

type Show = "no-discipler" | "no-lifeline" | "everybody"

const PAGE = 20

/** Who has nobody yet, newest first, and one tap to change that. */
export function Everyone({
  data,
  links,
  changeLifeline,
}: {
  data: DisciplesResponse
  links: ReturnType<typeof useLinks>
  changeLifeline: ReturnType<typeof useLifelines>
}) {
  const router = useRouter()
  const wanted = useSearchParams().get("show")
  const show: Show = wanted === "no-lifeline" || wanted === "everybody" ? wanted : "no-discipler"
  const [search, setSearch] = useState("")
  const [shown, setShown] = useState(PAGE)
  const [choosingFor, setChoosingFor] = useState<DisciplePerson | null>(null)
  const query = useDeferredValue(search).trim()
  const focusAfter = useFocusAfter(data)

  // The button goes away after the last of them, so the cursor goes on to the first new one.
  const rows = useRef<HTMLUListElement>(null)
  const before = useRef(shown)
  useEffect(() => {
    if (shown > before.current) rows.current?.children[before.current]?.querySelector("a")?.focus()
    before.current = shown
  }, [shown])

  const { people } = data
  const lists = useMemo<Record<Show, DisciplePerson[]>>(
    () => ({
      // The leaders come last. The map doesn't count them as waiting for somebody.
      "no-discipler": data.people.filter((person) => !disciplerOf(data, person.memberId)).sort((a, b) => Number(a.leader) - Number(b.leader)),
      "no-lifeline": data.people.filter((person) => lifelinesOf(data.lifelines, person.memberId).length === 0),
      everybody: data.people,
    }),
    [data],
  )
  const list = lists[show]
  const found = useMemo(() => searchPeople(list, query), [list, query])

  function choose(next: Show) {
    setShown(PAGE)
    replaceInAddress("show", next === "no-discipler" ? null : next)
  }

  /** Who they have, in a few words. */
  function company(person: DisciplePerson): string {
    const discipler = disciplerOf(data, person.memberId)
    const parts = [discipler && `${callName(discipler)} disciples them`, ...lifelinesOf(data.lifelines, person.memberId).map((one) => one.name)]
    return parts.filter(Boolean).join(", ") || "No discipler or Lifeline yet"
  }
  function detail(person: DisciplePerson): string {
    if (show === "everybody") return company(person)
    if (show === "no-discipler") {
      const theirs = walkingWith(data, person.memberId)
      if (theirs.length > 0) return `Disciples ${theNames(theirs)}`
      // Somebody has been named already. It only takes a leader to say yes.
      if (person.wrote.discipler) return `Wrote "${person.wrote.discipler}"`
    }
    return lastHere(person.lastSeen, data.today)
  }

  const inWords = {
    "no-discipler": withoutDiscipler(list),
    "no-lifeline": count(list.length, "isn't in a Lifeline yet", "aren't in a Lifeline yet") ?? "Everybody is in a Lifeline.",
    everybody: count(people.length, "is on file", "are on file")!,
  }[show]

  return (
    <div className="max-w-3xl space-y-5">
      <NamesPanel data={data} />
      <section aria-labelledby="in-words" className="space-y-3">
        <FilterChips
          label="Show"
          value={show}
          onChange={choose}
          options={[
            { value: "no-discipler", label: "No discipler" },
            { value: "no-lifeline", label: "No Lifeline" },
            { value: "everybody", label: "All" },
          ]}
          className="sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
        />
        <div>
          <h2 id="in-words" tabIndex={-1} className="title-lg outline-none">
            {inWords}
          </h2>
          <p role="status" className="mt-0.5 text-[0.9375rem] text-muted-foreground">
            {query ? (found.length === 1 ? "1 person found." : `${found.length} people found.`) : show !== "everybody" && list.length > 1 && "The newest are first."}
          </p>
        </div>
        {list.length > 0 && <SearchField label="Search these people" value={search} onValueChange={setSearch} />}
        {query && found.length === 0 ? (
          <Empty
            title={`Nobody called "${query}" here`}
            action={
              show !== "everybody" && searchPeople(people, query).length > 0 ? (
                <Button variant="outline" size="sm" onClick={() => choose("everybody")}>
                  Search everybody
                </Button>
              ) : undefined
            }
          >
            Try their nickname, or fewer letters.
          </Empty>
        ) : (
          found.length > 0 && (
            <ul ref={rows} className="panel divide-y-2 divide-muted overflow-hidden">
              {found.slice(0, query ? undefined : shown).map((person) => (
                <li key={person.memberId} className="flex items-center gap-1 pr-3 hover:bg-secondary">
                  <Link href={personHref(person.memberId, "everyone")} prefetch={false} className="block min-w-0 flex-1 py-2.5 pl-3.5 pr-1 -outline-offset-4">
                    <PersonLine person={person} detail={detail(person)} end={show === "everybody" && <Chevron />} />
                  </Link>
                  {show !== "everybody" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setChoosingFor(person)}
                      aria-haspopup="dialog"
                      aria-label={show === "no-discipler" ? `Choose a discipler for ${callName(person)}` : `Add ${callName(person)} to a Lifeline`}
                    >
                      {show === "no-discipler" ? "Choose" : "Add"}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )
        )}
        {!query && found.length > shown && (
          <Button variant="outline" className="w-full" onClick={() => setShown(shown + PAGE)}>
            Show {Math.min(PAGE, found.length - shown)} more
          </Button>
        )}
      </section>

      {choosingFor && show === "no-discipler" && (
        <DisciplerFor
          data={data}
          person={choosingFor}
          onClose={() => setChoosingFor(null)}
          onPick={(discipler) => {
            setChoosingFor(null)
            focusAfter("in-words")
            void links.give(discipler, choosingFor)
          }}
        />
      )}
      {choosingFor && show === "no-lifeline" && (
        <LifelineFor
          data={data}
          person={choosingFor}
          onClose={() => setChoosingFor(null)}
          onStart={() => router.push("/admin/disciples?view=lifelines")}
          onPick={(lifeline) => {
            setChoosingFor(null)
            focusAfter("in-words")
            void changeLifeline(lifeline, { join: [{ memberId: choosingFor.memberId, role: "member" }] }, `${callName(choosingFor)} is in ${lifeline.name} now`)
          }}
        />
      )}
    </div>
  )
}

/** "12 people don't have a discipler yet", or null for nobody. */
const count = (n: number, one: string, many: string) => (n === 0 ? null : n === 1 ? `1 person ${one}` : `${n} people ${many}`)
/** The map counts only whoever is waiting for somebody, and that isn't a leader. So this keeps the two apart. */
function withoutDiscipler(list: DisciplePerson[]): string {
  const leaders = list.filter(({ leader }) => leader).length
  const waiting = count(list.length - leaders, "doesn't have a discipler yet", "don't have a discipler yet")
  if (leaders === 0) return waiting ?? "Everybody has a discipler."
  const them = leaders === 1 ? "1 leader" : `${leaders} leaders`
  return waiting ? `${waiting}, and neither ${leaders === 1 ? "does" : "do"} ${them}` : `Everybody has a discipler, except ${them}`
}
