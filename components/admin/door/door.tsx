"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { noteDoor } from "@/components/admin/door/last-door"
import { Bars, type JustMarked } from "@/components/admin/door/bars"
import { ClosingSheet, type ClosingView } from "@/components/admin/door/closing-sheet"
import { DoorRow, DoorRowsLoading } from "@/components/admin/door/door-row"
import type { DoorState } from "@/components/admin/door/door-store"
import { NewFaceSheet } from "@/components/admin/door/new-face-sheet"
import { useLeftOnPhone, waitingWords } from "@/components/admin/door/on-this-phone"
import { PersonSheet } from "@/components/admin/door/person-sheet"
import { typedName } from "@/components/admin/door/typed-name"
import { useDoor } from "@/components/admin/door/use-door"
import { WalkInSheet } from "@/components/admin/door/walk-in-sheet"
import { EventSheet, useChosenEvent, useServerMinutes } from "@/components/admin/event-switcher"
import { callName, PersonName } from "@/components/admin/person-line"
import { PageHeader } from "@/components/admin/shell"
import { useKeyboardUp } from "@/lib/use-keyboard-up"
import { useSteadyTaps } from "@/components/admin/use-steady-taps"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { SearchField } from "@/components/ui/search-field"
import { Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent, DoorPerson } from "@/lib/api-types"
import { anotherIsOn, isOnNow, whenIsIt } from "@/lib/console-events"
import { clockTime, manilaDay, momentLabel, shortDay } from "@/lib/manila"
import { searchPeople } from "@/lib/search"
import { useWakeLock } from "@/lib/use-wake-lock"
import { cn } from "@/lib/utils"

const REFRESH_MS = 12_000

export function Door() {
  const wanted = useSearchParams().get("event")
  const { events, event, data, error, loading, choose, reload } = useChosenEvent()
  const now = useServerMinutes(data?.now)
  useWakeLock()

  // With an event in the address the list can load without waiting for the rest.
  const eventId = event?.id ?? (data ? null : wanted)
  if (eventId) return <EventDoor key={eventId} eventId={eventId} chosen={event} events={events} now={now} onChoose={choose} />

  if (loading) return <DoorLoading />
  return (
    <div className="mx-auto max-w-2xl px-4 pt-5 lg:pt-8">
      <PageHeader title="Door" />
      {error ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : (
        <Empty
          title="No events yet"
          action={
            <Button asChild>
              <Link href="/admin/events?new=1">Create an event</Link>
            </Button>
          }
        >
          The door opens for an event. Add today&apos;s, then come back here.
        </Empty>
      )}
    </div>
  )
}

/** The page in outline, so it doesn't rearrange itself when the event is known. */
function DoorLoading() {
  return (
    <div className="mx-auto max-w-6xl lg:px-8 lg:pt-8">
      <div className="max-lg:on-ink bg-foreground px-4 pb-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] text-background lg:bg-background lg:px-0 lg:text-foreground">
        <h1 className="min-h-11 pt-2.5 text-[1.0625rem] font-extrabold leading-snug lg:title-xl">Door</h1>
        <Count value={null} className="h-14 text-[3.5rem] lg:hidden" />
      </div>
      <div className="px-4 pt-2.5 lg:max-w-2xl lg:px-0">
        <Skeleton className="mb-5 h-14 rounded-xl" />
        <DoorRowsLoading />
      </div>
    </div>
  )
}

interface Section {
  title: string
  ids: string[]
}

const isHere = (state: DoorState, memberId: string) => state.marks.get(memberId)?.state === "attended"

/** Who goes where, for everyone who isn't in yet. Worked out once, then left alone (see `sections`). */
function arrange(state: DoorState): Section[] {
  const expected = (state.people ?? []).filter((person) => !isHere(state, person.memberId))
  const idsOf = (people: DoorPerson[]) => people.map((person) => person.memberId)
  if (state.event?.mode === "retreat") return [{ title: "Not yet", ids: idsOf(expected) }]

  const signedUp = expected.filter((person) => state.marks.get(person.memberId)?.state === "registered")
  const rest = expected.filter((person) => !signedUp.includes(person))
  return [
    { title: "Said they're coming", ids: idsOf(signedUp) },
    { title: "Came recently", ids: idsOf(rest.filter((person) => person.recent)) },
    { title: "Everyone else", ids: idsOf(rest.filter((person) => !person.recent)) },
  ]
}

/**
 * Tells the page how tall the header is that stays on top of it, so a name that
 * gets focus is never behind it. See .at-the-door in globals.css.
 */
function useHeaderOnTop() {
  const header = useRef<HTMLDivElement>(null)
  // Every time: it grows with the event's name, and with what there is to say about the day.
  useEffect(() => document.documentElement.style.setProperty("--door-header", `${header.current!.offsetHeight}px`))
  useEffect(() => {
    const { classList } = document.documentElement
    classList.add("at-the-door")
    return () => classList.remove("at-the-door")
  }, [])
  return header
}

function EventDoor({
  eventId,
  chosen,
  events,
  now,
  onChoose,
}: {
  eventId: string
  chosen: ConsoleEvent | null
  events: ConsoleEvent[]
  /** By the server's clock, once it has said so. */
  now: Date | null
  onChoose: (id: string) => void
}) {
  const { door, state } = useDoor(eventId, { refreshMs: REFRESH_MS, marking: true })
  useEffect(() => noteDoor(eventId), [eventId])
  const { people, marks, waiting } = state
  const event = state.event ?? chosen
  const retreat = event?.mode === "retreat"
  const params = useSearchParams()
  // Two at once, and nobody has said which door this is: then it also names the one that began first.
  const today = event && now && anotherIsOn(event, events, now, { anyThatIsOn: !params.has("event") })
  const unsent = { marks: waiting.size, undos: state.undosWaiting }
  const others = useLeftOnPhone(eventId)
  const waitingNow = waitingWords({ marks: unsent.marks + others.marks, undos: unsent.undos + others.undos })
  const header = useHeaderOnTop()
  const typing = useKeyboardUp()

  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState("")
  // Kept rather than worked out on every change: a row that moved the moment it
  // was marked put the next person under a finger that was tapping twice.
  const [sections, setSections] = useState<Section[] | null>(null)
  if (people && !sections) setSections(arrange(state))

  const [last, setLast] = useState<{ memberId: string; note?: string } | null>(null)
  const [said, setSaid] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState<{ first: string; last: string } | null>(null)
  const [walkingIn, setWalkingIn] = useState(false)
  const [switching, setSwitching] = useState(false)
  const [closing, setClosing] = useState<ClosingView | null>(params.get("close") === "1" ? "count" : null)
  const { onClickCapture, changed } = useSteadyTaps()

  const byId = new Map(people?.map((person) => [person.memberId, person]))
  // Undone here or on another phone. Forget them, or their sheet and their bar
  // would come back by themselves if they were marked again later.
  if (openId && people && !isHere(state, openId)) setOpenId(null)
  if (last && byId.has(last.memberId) && !isHere(state, last.memberId)) setLast(null)

  const present = (people ?? []).filter((person) => isHere(state, person.memberId))
  const hereCount = [...marks.values()].filter((mark) => mark.state === "attended").length
  const timeOf = (memberId: string) => {
    const at = marks.get(memberId)?.attendedAt
    return at && event?.phase === "today" ? clockTime(at) : null
  }

  function changeQuery(next: string) {
    setQuery(next)
    if (!next.trim()) setSections(arrange(state))
    if (next !== query) window.scrollTo(0, 0)
    setSaid(next.trim() && people ? foundWords(next.trim(), searchPeople(people, next)) : "")
  }

  /** For someone who can't see the results. Enter checks in the only one, so they have to know who that is. */
  function foundWords(typed: string, found: DoorPerson[]): string {
    if (found.length === 0) return `Nobody called ${typed}`
    if (found.length > 1) return `${found.length} people`
    const [{ firstName, lastName, memberId }] = found
    return `1 match: ${firstName} ${lastName}${isHere(state, memberId) ? ", already here" : ""}`
  }

  /** The next name typed replaces this one. */
  const readyForNext = useCallback(() => {
    if (!search.current?.value) return
    search.current.focus({ preventScroll: true })
    search.current.select()
  }, [])

  /** A closing sheet hands focus back to the button that opened it, a moment later. This comes after. */
  const backToSearch = () => setTimeout(readyForNext, 60)

  const mark = useCallback(
    (person: DoorPerson) => {
      door.mark(person.memberId)
      setLast({ memberId: person.memberId })
      setSaid(`${callName(person)} is here`)
      navigator.vibrate?.(20)
      readyForNext()
    },
    [door, readyForNext],
  )

  const tap = useCallback(
    (person: DoorPerson) => {
      changed()
      if (isHere(door.get(), person.memberId)) setOpenId(person.memberId)
      else mark(person)
    },
    [door, mark, changed],
  )

  function undo(person: DoorPerson, shown?: string | null) {
    door.undo(person.memberId, shown)
    setSaid(`${callName(person)} is no longer checked in`)
  }

  /** The bar goes when it is used. Someone on a keyboard carries on from the search; a thumb must not open one. */
  function keepKeyboardPlace(event: React.MouseEvent) {
    if (event.detail === 0) search.current?.focus()
  }

  /** Another leader may have closed it a moment ago. */
  function startClosing(view: ClosingView) {
    setClosing(view)
    void door.refresh()
  }

  function stopClosing() {
    setClosing(null)
    const next = new URLSearchParams(window.location.search)
    if (!next.has("close")) return
    next.delete("close")
    window.history.replaceState(null, "", `?${next}`)
  }

  const row = (person: DoorPerson) => (
    <li key={person.memberId}>
      <DoorRow
        person={person}
        here={isHere(state, person.memberId)}
        waiting={waiting.has(person.memberId)}
        time={timeOf(person.memberId)}
        keepFocus={query !== ""}
        onTap={tap}
      />
    </li>
  )

  function justMarked(): JustMarked | null {
    const person = last && byId.get(last.memberId)
    if (!person || !event || !isHere(state, person.memberId)) return null
    const time = timeOf(person.memberId)
    const onClose = (event: React.MouseEvent) => {
      setLast(null)
      keepKeyboardPlace(event)
    }
    if (state.already.has(person.memberId)) {
      return { title: `${callName(person)} was already in`, detail: time ? `Since ${time}` : `For ${shortDay(event.day)}`, onClose }
    }
    return {
      title: `${callName(person)} is here`,
      detail: waiting.has(person.memberId) ? "Not sent yet" : (last.note ?? time ?? `Saved under ${shortDay(event.day)}`),
      onUndo: (event) => {
        undo(person)
        keepKeyboardPlace(event)
      },
      onClose,
    }
  }

  function openPerson() {
    const person = openId ? byId.get(openId) : undefined
    const theirs = openId ? marks.get(openId) : undefined
    if (!person || !event || theirs?.state !== "attended") return null
    return (
      <PersonSheet
        person={person}
        mark={theirs}
        waiting={waiting.has(person.memberId)}
        event={event}
        onUndo={() => undo(person, theirs.attendedAt)}
        onClose={() => setOpenId(null)}
      />
    )
  }

  const searching = query.trim() !== ""
  const matches = searching && people ? searchPeople(people, query) : []
  const addButton = (className?: string) => (
    <Button
      variant="ink"
      className={className}
      aria-haspopup="dialog"
      onClick={() => (retreat ? setWalkingIn(true) : setAdding({ first: "", last: "" }))}
    >
      {retreat ? "Walk-in" : "New face"}
    </Button>
  )
  const closeButton = event && people && hereCount > 0 && (
    <Button variant="outline" size="lg" className="w-full" onClick={() => startClosing(event.doorClosedAt ? "recap" : "count")}>
      {event.doorClosedAt ? "See how it went" : "Close the door"}
    </Button>
  )
  const count = people ? hereCount : state.error ? "–" : null
  const notYet = retreat && people ? people.length - present.length : null
  const bars = (
    <Bars
      state={state}
      marked={justMarked()}
      waiting={waitingNow}
      typing={typing}
      onRetry={() => void door.refresh()}
      onProblemRead={door.clearProblem}
      onNoteRead={door.clearNote}
    />
  )

  return (
    <div onClickCapture={onClickCapture} className="mx-auto max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 lg:px-8">
      <p role="status" className="sr-only">
        {said}
      </p>
      <p role="status" className="sr-only">
        {waitingNow && `${waitingNow} waiting on this phone.`} {state.note}
      </p>

      <div className="min-w-0">
        <div ref={header} className="scrolls-when-short sticky top-0 z-20 bg-background">
          <header className="max-lg:on-ink relative overflow-hidden bg-foreground px-4 pb-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] text-background lg:overflow-visible lg:bg-background lg:px-0 lg:pb-3 lg:pt-8 lg:text-foreground">
            <div className="flex items-start justify-between gap-4">
              <h1 className="line-clamp-2 min-h-11 min-w-0 break-words pt-2.5 text-[1.0625rem] font-extrabold leading-snug lg:title-xl lg:pt-1">
                {event?.name ?? "Door"}
              </h1>
              {events.length > 1 && (
                <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-label="Change event"
                  onClick={() => setSwitching(true)}
                  className="-mr-1 min-h-11 shrink-0 rounded-lg px-1 text-[0.9375rem] font-bold text-on-ink underline underline-offset-4 lg:text-foreground lg:focus-visible:outline-foreground"
                >
                  Change
                </button>
              )}
            </div>
            <div className="relative lg:static">
              <div className="flex items-center gap-3 lg:hidden">
                <Count value={count} className="h-14 text-[56px]" />
                <p className="min-w-0 flex-1 font-extrabold leading-tight">
                  here
                  {notYet !== null && <span className="block font-bold tabular-nums text-on-ink">{notYet} not yet</span>}
                </p>
                {addButton()}
              </div>
              {event && event.phase !== "today" && (
                <p className="mt-1.5 text-sm font-bold">
                  {event.phase === "upcoming" ? "This is on" : now && isOnNow(event, now) ? "This began on" : "This was on"} {shortDay(event.day)}. Marks are saved
                  under that day.
                </p>
              )}
              {typing && bars}
            </div>
          </header>
          {today && !typing && (
            <div className="flex items-center justify-between gap-3 border-b-2 border-edge bg-primary text-primary-foreground px-4 py-2 lg:rounded-xl lg:border-2">
              <p role="status" className="min-w-0 break-words font-extrabold leading-snug">
                {today.name} is {whenIsIt(today, now)}.
              </p>
              <Button variant="outline" size="sm" className="shrink-0" onClick={() => onChoose(today.id)}>
                Go to its door
              </Button>
            </div>
          )}
          <div className="px-4 py-2.5 lg:px-0">
            <SearchField
              ref={search}
              label="Find someone by name or nickname"
              value={query}
              onValueChange={changeQuery}
              onKeyDown={(key) => {
                if (key.key !== "Enter" || matches.length !== 1) return
                key.preventDefault()
                if (key.repeat) return
                // In already: nothing to do, but the next name typed still has to replace this one.
                if (isHere(state, matches[0].memberId)) readyForNext()
                else mark(matches[0])
              }}
            />
          </div>
        </div>

        <div className="room-for-tabs space-y-6 px-4 pb-36 pt-0.5 lg:px-0 lg:pb-32">
          {!people ? (
            state.error ? (
              <LoadError message={state.error} onRetry={() => void door.refresh()} />
            ) : (
              <DoorRowsLoading />
            )
          ) : searching ? (
            matches.length > 0 ? (
              <ul className="space-y-2">{matches.map(row)}</ul>
            ) : (
              <NobodyCalled
                name={query.trim()}
                retreat={retreat}
                onAdd={() => (retreat ? setWalkingIn(true) : setAdding(typedName(query)))}
              />
            )
          ) : (
            <>
              {event && <ClosedNote event={event} onRecap={() => startClosing("recap")} />}
              {people.length === 0 && (
                <Empty title={retreat ? "Nobody has signed up yet" : "Nobody on file yet"}>
                  {retreat ? "Tap Walk-in when someone arrives." : "Tap New face when someone arrives."}
                </Empty>
              )}
              {withNewcomers(sections ?? [], state).map(
                ({ title, ids }) =>
                  ids.length > 0 && (
                    <section key={title}>
                      <h2 className="title-md mb-2">{title}</h2>
                      <ul className="space-y-2">{ids.map((id) => byId.get(id)).filter((person) => person !== undefined).map(row)}</ul>
                    </section>
                  ),
              )}
              {present.length > 0 && (
                <Disclosure title={retreat ? "Here" : "Here already"} detail={<span className="tabular-nums">{present.length}</span>}>
                  <ul className="space-y-2">{present.map(row)}</ul>
                </Disclosure>
              )}
              {closeButton && <div className="lg:hidden">{closeButton}</div>}
            </>
          )}
        </div>
      </div>

      <aside aria-label="Right now" className="hidden pt-8 lg:block">
        <div className="sticky top-8 space-y-5">
          <div className="on-ink rounded-2xl bg-foreground p-6 text-background">
            <Count value={count} className="-ml-1.5 h-28 text-[128px]" />
            <p className="mt-2 text-xl font-extrabold leading-tight">
              here
              {notYet !== null && <span className="ml-2 font-bold tabular-nums text-on-ink">{notYet} not yet</span>}
            </p>
            {addButton("mt-5 w-full")}
          </div>
          {present.length > 0 && <JustIn people={present} state={state} timeOf={timeOf} />}
          {closeButton}
        </div>
      </aside>

      {!typing && bars}

      <EventSheet open={switching} onClose={() => setSwitching(false)} events={events} chosenId={eventId} onChoose={onChoose} />
      {retreat && (
        <WalkInSheet open={walkingIn} eventId={eventId} over={event?.phase === "past"} onClose={() => setWalkingIn(false)} />
      )}
      {openPerson()}
      {adding && event && (
        <NewFaceSheet
          event={event}
          startWith={adding}
          canSaveInviter={state.canSaveHeadcount}
          onSaved={(person) => {
            door.add(person)
            setAdding(null)
            setLast({ memberId: person.memberId, note: "Introduce them to someone their age." })
            setSaid(`${callName(person)} is here`)
            backToSearch()
          }}
          onExisting={({ memberId, name }) => {
            setAdding(null)
            backToSearch()
            const person = byId.get(memberId)
            if (person && isHere(state, memberId)) return setOpenId(memberId)
            if (person) return mark(person)
            // Put on file since this phone loaded the list. The bar can say so once it has them.
            door.mark(memberId)
            setLast({ memberId })
            setSaid(`${name} is here`)
            void door.refresh({ full: true })
          }}
          onClose={() => setAdding(null)}
        />
      )}
      {closing && event && people && (
        <ClosingSheet
          event={event}
          here={hereCount}
          waiting={unsent}
          canSave={state.canSaveHeadcount}
          startOn={closing}
          onEvent={door.setEvent}
          onBackToList={() => {
            stopClosing()
            window.scrollTo(0, 0)
          }}
          onClose={stopClosing}
        />
      )}
    </div>
  )
}

/** People who weren't there when the list was arranged, or whose check-in was undone: at the end, so nobody moves. */
function withNewcomers(sections: Section[], state: DoorState): Section[] {
  const placed = new Set(sections.flatMap((section) => section.ids))
  const others = (state.people ?? []).filter(({ memberId }) => !placed.has(memberId) && !isHere(state, memberId))
  if (others.length === 0) return sections
  return sections.map((section, i) =>
    i === sections.length - 1 ? { ...section, ids: [...section.ids, ...others.map((person) => person.memberId)] } : section,
  )
}

function Count({ value, className }: { value: number | string | null; className?: string }) {
  if (value === null) return <span className={cn("skeleton block w-16 rounded-lg bg-ink-line", className)} />
  return (
    <span className={cn("flex items-center font-black tabular-nums leading-none tracking-[-0.04em] text-primary", className)}>{value}</span>
  )
}

function ClosedNote({ event, onRecap }: { event: ConsoleEvent; onRecap: () => void }) {
  const { doorClosedAt, doorClosedBy, headcount } = event
  if (!doorClosedAt) return null
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl bg-secondary py-2.5 pl-3.5 pr-2 leading-snug">
      <p className="min-w-0 font-extrabold">
        Closed by {doorClosedBy ?? "a leader"}
        <span className="block text-sm font-semibold tabular-nums text-muted-foreground">
          {manilaDay(doorClosedAt) === manilaDay() ? clockTime(doorClosedAt) : momentLabel(doorClosedAt)}
          {headcount !== null && `, ${headcount} in the room`}
        </span>
      </p>
      <Button variant="ghost" size="sm" aria-haspopup="dialog" onClick={onRecap} className="shrink-0 underline underline-offset-4">
        Recap
      </Button>
    </div>
  )
}

function NobodyCalled({ name, retreat, onAdd }: { name: string; retreat: boolean; onAdd: () => void }) {
  return (
    <Empty
      title={retreat ? `Nobody called “${name}” has signed up` : `Nobody called “${name}” on file`}
      className="break-words"
      action={<Button onClick={onAdd}>{retreat ? "Sign them up now" : "Add as a new face"}</Button>}
    >
      Try the first few letters, or their nickname.
    </Empty>
  )
}

/** On a laptop there's room to see the last few people through the door. */
function JustIn({ people, state, timeOf }: { people: DoorPerson[]; state: DoorState; timeOf: (memberId: string) => string | null }) {
  const at = (person: DoorPerson) => state.marks.get(person.memberId)?.attendedAt ?? ""
  const latest = [...people].sort((a, b) => at(b).localeCompare(at(a))).slice(0, 5)
  return (
    <section className="panel px-5 py-4">
      <h2 className="title-md">Just came in</h2>
      <ul className="mt-1 divide-y-2 divide-muted">
        {latest.map((person) => (
          <li key={person.memberId} className="flex items-baseline justify-between gap-3 py-2.5">
            <PersonName person={person} className="min-w-0 break-words" />
            <span className="shrink-0 text-sm font-bold tabular-nums text-muted-foreground">{timeOf(person.memberId)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
