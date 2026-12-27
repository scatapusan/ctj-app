"use client"

import { useEffect, useMemo, useState } from "react"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { useConsole } from "@/components/admin/console"
import { disciplerOf, personIn, walkingWith } from "@/components/admin/disciples/changes"
import { DisciplerFor } from "@/components/admin/disciples/choose"
import { Face } from "@/components/admin/disciples/map/face"
import { Holdable, inRows, LaceLine, Spider } from "@/components/admin/disciples/map/spider"
import { Held, NOBODY, ontoWhom, Tray } from "@/components/admin/disciples/map/tray"
import { giveTo, useDrag } from "@/components/admin/disciples/map/use-drag"
import { namesOf, websOf } from "@/components/admin/disciples/map/web"
import { WhoSheet } from "@/components/admin/disciples/map/who-sheet"
import type { useLinks } from "@/components/admin/disciples/use-links"
import type { useWeMet } from "@/components/admin/disciples/use-we-met"
import { callName } from "@/components/admin/person-line"
import type { Say } from "@/components/admin/talking"
import { replaceInAddress } from "@/components/admin/use-opened"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { laceOf, type Lace } from "@/lib/keeping-up"
import { daysBetween } from "@/lib/manila"
import { cn } from "@/lib/utils"

type Look = "all" | "talk" | "study"

/** Four weeks without a Bible study is worth asking about. */
const NO_STUDY_DAYS = 28

const people = (n: number) => (n === 1 ? "1 person has" : `${n} people have`)

/** With more than this many who wait, they stand in two rows, and there's a search. */
const MANY = 12
/** Faces side by side, off the edge of a phone. On a laptop and on paper all of them are in sight. */
const SHELF =
  "scrollbar-none -mx-4 gap-1 overflow-x-auto px-4 py-1 sm:-mx-6 sm:px-6 print:flex print:flex-wrap print:overflow-visible lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-y-3 lg:overflow-visible lg:px-0"
const TWO_ROWS = "grid auto-cols-[84px] grid-flow-col grid-rows-2 lg:grid-flow-row lg:auto-cols-auto lg:grid-rows-none"

/** Whom each choice points out. It's about what's on record: a leader may have talked with them and not said so here. */
const LOOKS: Record<Look, { label: string; isIt: (person: DisciplePerson, today: string) => boolean; inWords: (n: number) => string }> = {
  all: { label: "Everyone", isIt: () => false, inWords: () => "" },
  talk: {
    label: "Not talked with lately",
    isIt: ({ talked }, today) => laceOf(talked, today) !== "tight",
    inWords: (n) => (n === 0 ? "Somebody has talked with everyone here in the last two weeks." : `${people(n)} no talk on record in the last two weeks. Look for the yellow rings.`),
  },
  study: {
    label: "No Bible study lately",
    isIt: ({ study }, today) => !study || daysBetween(study.day, today) > NO_STUDY_DAYS,
    inWords: (n) => (n === 0 ? "Everyone here was at a Bible study in the last four weeks." : `${people(n)} no Bible study on record in the last four weeks. Look for the yellow rings.`),
  },
}

/**
 * Who's whose, as webs of laces: whoever disciples stands in the middle. Hold
 * someone and put them with somebody else, or tap them for the same and more.
 */
export function DisciplesMap({
  data,
  links,
  say,
  weMet,
}: {
  data: DisciplesResponse
  links: ReturnType<typeof useLinks>
  say: Say
  weMet: ReturnType<typeof useWeMet>["open"]
}) {
  const { memberId: me } = useConsole()
  const { today } = data
  const [look, setLook] = useState<Look>("all")
  const [open, setOpen] = useState<string | null>(null)
  const [moving, setMoving] = useState<DisciplePerson | null>(null)
  const [messaging, setMessaging] = useState<DisciplePerson | null>(null)
  /** Who has just moved, for a moment. */
  const [landed, setLanded] = useState<string | null>(null)
  const { webs, free, waiting } = useMemo(() => websOf(data, me), [data, me])
  const nameOf = useMemo(() => namesOf(data.people, me), [data.people, me])
  const { dragged, held: heldRef, handles } = useDrag((person, onto) => {
    if (onto === NOBODY) return void links.release(person)
    const discipler = personIn(data, onto)
    if (discipler && discipler !== person) move(person, discipler)
  })
  function move(person: DisciplePerson, discipler: DisciplePerson) {
    setLanded(person.memberId)
    void links.give(discipler, person)
  }
  // Only for as long as it takes to see it.
  useEffect(() => {
    if (!landed) return
    const timer = setTimeout(() => setLanded(null), 1500)
    return () => clearTimeout(timer)
  }, [landed])
  const held = dragged?.person ?? null

  const wordsAbout = look === "study" ? "study" : "talk"
  const isChosen = (person: DisciplePerson) => LOOKS[look].isIt(person, today)
  // Whoever disciples others may be waiting for somebody too, and is one person.
  const chosen = new Set([...webs.flatMap(({ around }) => around), ...waiting].filter(isChosen)).size
  const countOf = (memberId: string) => walkingWith(data, memberId).length
  const about = open ? personIn(data, open) : null
  const tap = (person: DisciplePerson) => setOpen(person.memberId)

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <p className="text-[1.0625rem] [text-wrap:pretty]">To move someone, hold them and drag them to another discipler. Tap anyone to see more.</p>
        <Legend />
        <FilterChips
          label="Point out"
          value={look}
          onChange={setLook}
          options={(Object.keys(LOOKS) as Look[]).map((value) => ({ value, label: LOOKS[value].label }))}
          className="sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0"
        />
        <p role="status" className="text-[0.9375rem] font-bold empty:hidden">
          {LOOKS[look].inWords(chosen)}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
        {/* On a phone, whoever waits comes first, then the webs, and then the leaders with nobody yet. */}
        <div className="contents lg:sticky lg:top-6 lg:block lg:min-w-0 lg:space-y-6">
          {waiting.length > 0 && (
            <section aria-labelledby="waiting" className="min-w-0">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3">
                <h2 id="waiting" className="title-md">
                  No discipler yet <span className="font-semibold text-muted-foreground">{waiting.length}</span>
                </h2>
                {/* On the first day that's everyone. */}
                {waiting.length > MANY && (
                  <Button variant="link" size="sm" className="-my-2 px-0 lg:-my-1 print:hidden" onClick={() => replaceInAddress("view", "everyone")}>
                    Search by name
                  </Button>
                )}
              </div>
              <ul className={cn(SHELF, waiting.length > MANY ? TWO_ROWS : "flex", "lg:max-h-[min(25rem,45vh)] lg:overflow-y-auto print:max-h-none")}>
                {waiting.map((person) => (
                  <li key={person.memberId} className="w-[84px] shrink-0 lg:w-auto">
                    <Holdable person={person} held={held} onTap={() => tap(person)} handles={handles}>
                      <Face person={person} name={nameOf(person)} today={today} has={countOf(person.memberId)} chosen={isChosen(person)} about={wordsAbout} />
                    </Holdable>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {free.length > 0 && (
            <section aria-labelledby="free" className="order-last min-w-0">
              <h2 id="free" className="title-md mb-2">
                Leaders with nobody yet
              </h2>
              <ul className={cn(SHELF, "flex")}>
                {free.map((person) => {
                  const canLand = held !== null && held.memberId !== person.memberId
                  return (
                    <li
                      key={person.memberId}
                      {...(canLand && giveTo(person.memberId))}
                      className={cn("w-[84px] shrink-0 rounded-xl border-2 border-dashed border-border lg:w-auto", dragged?.over === person.memberId && "border-solid border-foreground bg-secondary")}
                    >
                      <Holdable person={person} held={held} onTap={() => tap(person)} handles={handles}>
                        <Face person={person} name={nameOf(person)} today={today} bare />
                      </Holdable>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
        <div className="grid min-w-0 gap-x-4 lg:grid-cols-2 [grid-auto-flow:dense]" style={webs.length > 0 ? inRows : undefined}>
          {webs.map((web) => (
            <Spider
              key={web.hub.memberId}
              web={web}
              today={today}
              nameOf={nameOf}
              held={held}
              over={dragged?.over === web.hub.memberId}
              landed={landed}
              countOf={countOf}
              isChosen={isChosen}
              about={wordsAbout}
              handles={handles}
              onTap={tap}
            />
          ))}
          {webs.length === 0 && (
            <p className="rounded-2xl border-2 border-dashed border-border px-5 py-6 text-center text-muted-foreground lg:col-span-2">
              Nobody disciples anyone yet. Drag someone onto a leader to begin.
            </p>
          )}
        </div>
      </div>

      {dragged?.touch && <Tray dragged={dragged} now={disciplerOf(data, dragged.person.memberId)} disciplers={[...webs.map(({ hub }) => hub), ...free]} today={today} nameOf={nameOf} />}
      {dragged && (
        <Held ref={heldRef} dragged={dragged} name={nameOf(dragged.person)} today={today} onto={ontoWhom(dragged.over, data.people, nameOf)} />
      )}

      {about && (
        <WhoSheet
          person={about}
          data={data}
          me={me}
          say={say}
          onClose={() => setOpen(null)}
          onMove={() => {
            setOpen(null)
            setMoving(about)
          }}
          onMessage={() => {
            setOpen(null)
            setMessaging(about)
          }}
          onWeMet={() => {
            setOpen(null)
            weMet({ personId: about.memberId })
          }}
        />
      )}
      {moving && (
        <DisciplerFor
          data={data}
          person={moving}
          onClose={() => setMoving(null)}
          onPick={(discipler) => {
            setMoving(null)
            move(moving, discipler)
          }}
          onNobody={() => {
            setMoving(null)
            void links.release(moving)
          }}
        />
      )}
      <ContactSheet
        person={messaging && { memberId: messaging.memberId, name: callName(messaging) }}
        about="meet"
        onClose={() => setMessaging(null)}
        onReached={(how) => messaging && void say(messaging, how)}
      />
    </div>
  )
}

const LACES: [Lace, string][] = [
  ["tight", "Talked in the last two weeks"],
  ["loose", "Two weeks to six"],
  ["dashed", "No talk in six weeks"],
]

function Legend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-semibold">
      {LACES.map(([lace, words]) => (
        <li key={lace} className="flex items-center gap-2">
          <svg viewBox="0 0 36 12" className="h-3 w-9 shrink-0" aria-hidden="true">
            <LaceLine d="M6 6H30" lace={lace} />
          </svg>
          {words}
        </li>
      ))}
    </ul>
  )
}
