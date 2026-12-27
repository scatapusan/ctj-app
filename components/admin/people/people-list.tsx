"use client"

import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { AddLeaderSheet } from "@/components/admin/people/add-leader-sheet"
import { readView, recallPeople, rememberPeople, saveView, type ListPerson } from "@/components/admin/people/list-memory"
import { callName, Chevron, lastHere, PersonName } from "@/components/admin/person-line"
import { PageHeader } from "@/components/admin/shell"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { NativeSelect } from "@/components/ui/native-select"
import { SearchField } from "@/components/ui/search-field"
import { Loading } from "@/components/ui/skeleton"
import { GroupTag, Tag } from "@/components/ui/tag"
import { SEMINARS } from "@/lib/insights"
import { manilaDay, shortDay } from "@/lib/manila"
import { searchPeople } from "@/lib/search"
import { cn } from "@/lib/utils"

type Show = "everyone" | "youth" | "ya" | "core" | "new" | "missing" | "guests" | "no-pin"

/** The filters, as they appear in the address (?show=). */
const SHOW: Record<Show, { label: string; has: (person: ListPerson) => boolean; none: string; why?: string }> = {
  everyone: { label: "Everyone", has: () => true, none: "Nobody is on file yet" },
  youth: { label: "Youth", has: (person) => person.group === "youth", none: "Nobody aged 12 to 22" },
  ya: { label: "YA", has: (person) => person.group === "ya", none: "Nobody aged 23 or over" },
  core: { label: "Core", has: (person) => person.core, none: "No core leaders" },
  new: {
    label: "New",
    has: (person) => person.kind === "first-timer",
    none: "Nobody new at the last two events",
  },
  missing: {
    label: "Not seen lately",
    has: (person) => person.kind === "missing",
    none: "Nobody we're sure about",
    why: "It takes two events someone wasn't at, both with a list that matched the headcount.",
  },
  guests: { label: "Guests", has: (person) => person.guest, none: "No guests on file" },
  "no-pin": { label: "No PIN yet", has: (person) => person.pinUnset, none: "Everyone has chosen a PIN" },
}

/** ?without=freedom-day */
const seminarSlug = (label: string) => label.toLowerCase().replace(" ", "-")

const byName = new Intl.Collator("en", { sensitivity: "base" })
const compareNames = (a: ListPerson, b: ListPerson) =>
  byName.compare(callName(a), callName(b)) || byName.compare(a.lastName, b.lastName)
/** Most recent first, and people who haven't come yet at the end. */
const compareLastHere = (a: ListPerson, b: ListPerson) =>
  (b.lastSeen?.day ?? "").localeCompare(a.lastSeen?.day ?? "") || compareNames(a, b)

function setFilter(name: string, value: string | null) {
  const next = new URLSearchParams(window.location.search)
  if (value) next.set(name, value)
  else next.delete(name)
  // Not next.size: an iPhone that stopped at iOS 16 doesn't have it, and no filter would ever be set.
  const query = next.toString()
  window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname)
}

const PILL = "h-11 rounded-full pl-4 pr-9"
/**
 * In px, and so is the most its headings grow: in rem, somebody with big letters
 * on a laptop had no room left for the names. From 1160 px on, because on a
 * tablet the menu at the side is there too.
 */
const COLUMNS = "min-[72.5em]:grid min-[72.5em]:grid-cols-[minmax(0,1fr)_136px_120px_288px] min-[72.5em]:items-center min-[72.5em]:gap-x-4"

export function PeopleList() {
  const { isAdmin, memberId: leaderId } = useConsole()
  const params = useSearchParams()
  const { data, error, reload } = useLeaderData<{ people: ListPerson[] }>("/api/admin/members")
  const people = data?.people ?? recallPeople(leaderId)
  const [search, setSearch] = useState("")
  const [adding, setAdding] = useState(false)
  const query = useDeferredValue(search)
  const today = manilaDay()
  const list = useRef<HTMLUListElement>(null)

  const wanted = params.get("show") ?? ""
  const show: Show = wanted in SHOW && (wanted !== "no-pin" || isAdmin) ? (wanted as Show) : "everyone"
  const seminar = SEMINARS.find(({ label }) => seminarSlug(label) === params.get("without"))
  const byLastHere = params.get("sort") === "last-here"

  useEffect(() => {
    if (data) rememberPeople(leaderId, data.people)
  }, [data, leaderId])

  // Back from someone's page: the same search, the same place in the list.
  const [leftAt] = useState(readView)
  const putBack = useRef(false)
  useLayoutEffect(() => {
    if (leftAt) setSearch(leftAt.search)
  }, [leftAt])
  useLayoutEffect(() => {
    if (!leftAt || putBack.current || !people || query !== leftAt.search) return
    putBack.current = true
    // The bar's own People link leaves the filters behind, and that's another list.
    if (leftAt.filters !== window.location.search) return
    window.scrollTo(0, leftAt.scroll)
    if (leftAt.opened) document.getElementById(`person-${leftAt.opened}`)?.focus({ preventScroll: true })
    // Once is enough: a refresh after this starts at the top.
    saveView({ ...leftAt, scroll: 0, opened: null })
  }, [leftAt, people, query])

  // A link may land on a filter at the far end of the row. The counts change its width, so wait for them.
  // Only the row moves: scrollIntoView would take the page along, away from the place just put back.
  const chipRow = useRef<HTMLDivElement>(null)
  const loaded = people !== null
  useEffect(() => {
    const row = chipRow.current!.firstElementChild!
    const middleOf = (element: Element) => element.getBoundingClientRect().left + element.clientWidth / 2
    row.scrollLeft += middleOf(row.querySelector("[aria-pressed=true]")!) - middleOf(row)
  }, [loaded])

  function type(next: string) {
    setSearch(next)
    saveView({ search: next, scroll: 0, filters: window.location.search, opened: null })
  }

  const sorted = useMemo(
    () => (people ? [...people].sort(byLastHere ? compareLastHere : compareNames) : []),
    [people, byLastHere],
  )
  const inScope = useMemo(
    () => (seminar ? sorted.filter((person) => !person.milestones[seminar.key]) : sorted),
    [sorted, seminar],
  )
  const inFilter = useMemo(() => inScope.filter(SHOW[show].has), [inScope, show])
  const shown = useMemo(() => searchPeople(inFilter, query), [inFilter, query])
  // Someone who is on file but filtered out must not look like someone who isn't.
  const elsewhere = useMemo(
    () => (shown.length === 0 && query.trim() ? searchPeople(sorted, query).length : 0),
    [shown, sorted, query],
  )

  const chips = (Object.keys(SHOW) as Show[])
    .filter((key) => key !== "no-pin" || isAdmin)
    .map((key) => ({ value: key, label: SHOW[key].label, count: people ? inScope.filter(SHOW[key].has).length : undefined }))

  function showEveryone() {
    window.history.replaceState(null, "", window.location.pathname)
  }

  /** Up and down between rows, from the search box too. */
  function onArrow(event: React.KeyboardEvent) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
    const rows = [...(list.current?.querySelectorAll<HTMLElement>("a") ?? [])]
    const at = rows.indexOf(document.activeElement as HTMLElement)
    if (at === -1 && event.key === "ArrowUp") return
    event.preventDefault()
    rows[Math.max(0, at + (event.key === "ArrowDown" ? 1 : -1))]?.focus()
  }

  const count = `${shown.length} ${shown.length === 1 ? "person" : "people"}`

  return (
    <>
      <PageHeader title="People">
        {isAdmin && (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            Add a leader
          </Button>
        )}
      </PageHeader>

      <div className="space-y-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <SearchField label="Search people" value={search} onValueChange={type} onKeyDown={onArrow} />
          <div className="flex gap-2 lg:items-center">
            <NativeSelect
              aria-label="Seminar record"
              value={seminar ? seminarSlug(seminar.label) : ""}
              onChange={(event) => setFilter("without", event.target.value || null)}
              className={PILL}
            >
              <option value="">Seminars: any</option>
              {SEMINARS.map(({ key, label }) => (
                <option key={key} value={seminarSlug(label)}>
                  No {label} yet
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label="Sort by"
              value={byLastHere ? "last-here" : ""}
              onChange={(event) => setFilter("sort", event.target.value || null)}
              className={PILL}
            >
              <option value="">A to Z</option>
              <option value="last-here">Last here</option>
            </NativeSelect>
          </div>
        </div>
        <div ref={chipRow}>
          <FilterChips
            label="Show"
            value={show}
            onChange={(next) => setFilter("show", next === "everyone" ? null : next)}
            options={chips}
            className="sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:px-0"
          />
        </div>
      </div>

      <div className="mt-3 space-y-2.5">
        {error && people && <StaleNote message={error} onRetry={reload} />}
        {error && !people ? (
          <LoadError message={error} onRetry={reload} />
        ) : !people ? (
          <Loading label="Loading people" rows={8} />
        ) : (
          <>
            <p role="status" className={cn("px-1 text-[0.9375rem] font-bold text-muted-foreground", shown.length === 0 && "sr-only")}>
              {seminar ? `${count} with no ${seminar.label} record yet` : count}
            </p>
            {shown.length === 0 ? (
              elsewhere > 0 ? (
                <Empty
                  title={`${elsewhere === 1 ? "1 match is" : `${elsewhere} matches are`} outside this filter`}
                  action={
                    <Button variant="outline" size="sm" onClick={showEveryone}>
                      Search everyone
                    </Button>
                  }
                />
              ) : query.trim() ? (
                <Empty
                  title={`Nobody called "${query.trim()}"`}
                  action={
                    <Button variant="outline" size="sm" onClick={() => type("")}>
                      Clear search
                    </Button>
                  }
                >
                  Try their nickname, or just the first few letters.
                </Empty>
              ) : (
                <Empty title={seminar && sorted.some(SHOW[show].has) ? `Everyone here has a ${seminar.label} record` : SHOW[show].none}>
                  {SHOW[show].why}
                </Empty>
              )
            ) : (
              <div className="panel overflow-hidden">
                <div
                  aria-hidden="true"
                  className={cn("hidden border-b-2 border-edge bg-secondary px-4 py-2.5 pr-11 text-[min(0.875rem,16px)] font-extrabold leading-5", COLUMNS)}
                >
                  <span className="pl-14">Name</span>
                  <span>Group</span>
                  <span>Last here</span>
                  <span className="grid grid-cols-4 text-center">
                    {SEMINARS.map(({ key, label }) => (
                      <span key={key}>{label}</span>
                    ))}
                  </span>
                </div>
                <ul ref={list} onKeyDown={onArrow} className="divide-y-2 divide-muted">
                  {shown.map((person) => (
                    <li key={person.memberId}>
                      <PersonRow
                        person={person}
                        today={today}
                        onOpen={() =>
                          saveView({ search, scroll: window.scrollY, filters: window.location.search, opened: person.memberId })
                        }
                      />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>

      {isAdmin && <AddLeaderSheet open={adding} onClose={() => setAdding(false)} onAdded={reload} />}
    </>
  )
}

function PersonRow({ person, today, onOpen }: { person: ListPerson; today: string; onOpen: () => void }) {
  const { memberId, lastSeen, milestones } = person
  const recorded = SEMINARS.filter(({ key }) => milestones[key]).map(({ label }) => label)
  return (
    <Link
      id={`person-${memberId}`}
      href={`/admin/members/${memberId}`}
      // Eighty rows would each ask the server for a page nobody has opened.
      prefetch={false}
      onClick={onOpen}
      className="flex min-h-[68px] items-center gap-3 px-3.5 py-2.5 -outline-offset-4 hover:bg-secondary lg:px-4 min-[72.5em]:min-h-[60px] min-[72.5em]:py-2"
    >
      <span className={cn("min-w-0 flex-1", COLUMNS)}>
        <span className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={`${callName(person)} ${person.lastName}`} photoUrl={person.photoUrl} seed={memberId} />
          <span className="min-w-0 flex-1">
            <PersonName person={person} className="line-clamp-2 text-[1.0625rem]" />
            <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 min-[72.5em]:hidden">
              <Tags person={person} />
              <span className="text-sm text-muted-foreground">{lastHere(lastSeen, today)}</span>
            </span>
          </span>
        </span>
        <span className="hidden flex-wrap gap-1 min-[72.5em]:flex">
          <Tags person={person} />
        </span>
        <span className="hidden text-[0.9375rem] min-[72.5em]:block">{lastSeen ? (lastSeen.day === today ? "Today" : shortDay(lastSeen.day, today)) : "Not yet"}</span>
        <span className="hidden grid-cols-4 justify-items-center min-[72.5em]:grid">
          <span className="sr-only">{recorded.length ? `Seminars recorded: ${recorded.join(", ")}` : "No seminars recorded yet"}</span>
          {SEMINARS.map(({ key }) => (
            <Eyelet key={key} done={milestones[key]} />
          ))}
        </span>
      </span>
      <Chevron />
    </Link>
  )
}

/** One hole of the lace on their page: filled when it's recorded, dashed when there's no record yet. */
function Eyelet({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={cn("size-5", done ? "text-foreground" : "text-border")}>
      <circle
        cx="10"
        cy="10"
        r="8"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={done ? undefined : "3.14 3.14"}
        className={done ? "fill-primary" : "fill-none"}
      />
    </svg>
  )
}

function Tags({ person }: { person: ListPerson }) {
  return (
    <>
      <GroupTag group={person.group} core={person.core} />
      {person.admin && <Tag tone="cream">Admin</Tag>}
      {person.guest && <Tag>Guest</Tag>}
    </>
  )
}
