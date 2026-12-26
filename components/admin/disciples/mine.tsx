"use client"

import { useState } from "react"
import Link from "next/link"
import { useConsole } from "@/components/admin/console"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { disciplerOf, lifelinesOf, personIn, soonestFirst, walkingWith, type Change } from "@/components/admin/disciples/changes"
import { DiscipleCard } from "@/components/admin/disciples/disciple-card"
import { MyLifeline } from "@/components/admin/disciples/my-lifeline"
import { MyWrittenLifeline, NamesAboutMe } from "@/components/admin/disciples/names-people-wrote"
import { PickPersonSheet } from "@/components/admin/disciples/pick-person"
import { useFocusAfter } from "@/components/admin/disciples/use-focus-after"
import type { useLifelines } from "@/components/admin/disciples/use-lifelines"
import type { useLinks } from "@/components/admin/disciples/use-links"
import type { SayTalked } from "@/components/admin/disciples/use-talked"
import type { useWeMet } from "@/components/admin/disciples/use-we-met"
import { byName } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName, lastHere, PersonLine } from "@/components/admin/person-line"
import { replaceInAddress } from "@/components/admin/use-opened"
import { EventPrint } from "@/components/brand/event-print"
import { Button } from "@/components/ui/button"
import type { DiscipleLink, DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { meetsOn } from "@/lib/discipling-rules"
import { laceOf, longestWaitFirst } from "@/lib/keeping-up"

/** This leader's own: the Lifelines they lead, the people they disciple, and who they hope to. */
export function Mine({
  data,
  origin,
  links,
  changeLifeline,
  change,
  weMet,
  sayTalked,
}: {
  data: DisciplesResponse
  origin: string
  links: ReturnType<typeof useLinks>
  changeLifeline: ReturnType<typeof useLifelines>
  change: (apply: Change) => void
  weMet: ReturnType<typeof useWeMet>["open"]
  sayTalked: SayTalked
}) {
  const { memberId } = useConsole()
  const [adding, setAdding] = useState<DiscipleLink["kind"] | null>(null)
  const [messaging, setMessaging] = useState<DisciplePerson | null>(null)
  const focusAfter = useFocusAfter(data)

  const { today, people } = data
  const me = personIn(data, memberId)!
  const lifelines = lifelinesOf(data.lifelines, memberId, { leading: true }).sort(soonestFirst(today))
  // Whoever has waited longest for a word comes first. Decided once, so everyone keeps their place when one is recorded.
  const theirs = walkingWith(data, memberId).sort(byName)
  const [order] = useState(() => [...theirs].sort(longestWaitFirst).map((person) => person.memberId))
  const placeOf = ({ memberId: id }: DisciplePerson) => (order.includes(id) ? order.indexOf(id) : order.length)
  const disciples = [...theirs].sort((a, b) => placeOf(a) - placeOf(b))
  const hoped = walkingWith(data, memberId, "prospect").sort(byName)

  // For someone just starting, the names people wrote come first. After that they wait below.
  // Decided once, so the list doesn't move away under the thumb that is saying yes to it.
  const [namesFirst] = useState(disciples.length === 0)
  const names = (
    <>
      <MyWrittenLifeline data={data} links={links} changeLifeline={changeLifeline} change={change} />
      <NamesAboutMe data={data} links={links} />
    </>
  )

  function add(person: DisciplePerson) {
    setAdding(null)
    void (adding === "prospect" ? links.hope(me, person) : links.give(me, person))
  }

  /** What to know about someone before choosing them. */
  function whereTheyAre(person: DisciplePerson): string {
    const discipler = disciplerOf(data, person.memberId)
    if (discipler) return `${callName(discipler)} disciples them`
    return hoped.includes(person) ? "You hope to disciple them" : lastHere(person.lastSeen, today)
  }

  return (
    <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-8">
        {lifelines.length > 0 && (
          <section aria-labelledby="my-lifelines">
            <h2 id="my-lifelines" className="sr-only">
              {lifelines.length === 1 ? "Your Lifeline" : "Your Lifelines"}
            </h2>
            <ul className="space-y-3">
              {lifelines.map((lifeline) => (
                <li key={lifeline.id}>
                  <MyLifeline lifeline={lifeline} data={data} origin={origin} weMet={weMet} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {namesFirst && names}
        {disciples.length > 0 ? (
          <section aria-labelledby="my-disciples">
            <SectionTitle id="my-disciples" title="Your disciples" onAdd={() => setAdding("disciple")} addLabel="Add a disciple" />
            <p className="-mt-1.5 mb-3 text-[15px] text-muted-foreground">
              {disciples.length > 1 && "Whoever has waited longest is first. "}Each mark is a week, up to this one.
            </p>
            <ul className="space-y-3">
              {disciples.map((person, i) => (
                <li key={person.memberId}>
                  <DiscipleCard
                    person={person}
                    data={data}
                    me={memberId}
                    onTalked={() => void sayTalked(person)}
                    // Nothing else on the screen is more pressing than somebody who has waited a while.
                    first={i === 0 && laceOf(person.talked, today) !== "tight" && !lifelines.some((lifeline) => meetsOn(lifeline, today))}
                    onWeMet={() => weMet({ personId: person.memberId })}
                    onMessage={() => setMessaging(person)}
                  />
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <Beginning seed={memberId} waiting={people.filter((person) => !disciplerOf(data, person.memberId)).length} onChoose={() => setAdding("disciple")} />
        )}
        {!namesFirst && names}
      </div>

      <section aria-labelledby="hoping" className="min-w-0">
        <SectionTitle id="hoping" title="Hoping to disciple" onAdd={() => setAdding("prospect")} addLabel="Add someone you hope to disciple" />
        <NamesAboutMe data={data} links={links} hoping />
        {hoped.length > 0 ? (
          <>
            <p className="-mt-1.5 mb-3 text-[15px] text-muted-foreground">Pray for them, then ask them. Only leaders see this list.</p>
            <ul className="space-y-2.5">
              {hoped.map((person) => (
                <Hoped
                  key={person.memberId}
                  person={person}
                  detail={disciplerOf(data, person.memberId) ? whereTheyAre(person) : lastHere(person.lastSeen, today)}
                  onStart={() => {
                    focusAfter("hoping")
                    void links.give(me, person)
                  }}
                  onRemove={() => {
                    focusAfter("hoping")
                    void links.end(memberId, person, `${callName(person)} is off your list`)
                  }}
                />
              ))}
            </ul>
          </>
        ) : (
          <p className="rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-[15px] text-muted-foreground">
            Is there someone you&apos;ve been praying for? Add them, so you don&apos;t forget to ask. Only leaders see this list.
          </p>
        )}
      </section>

      {adding && (
        <PickPersonSheet
          title={adding === "disciple" ? "Who will you disciple?" : "Who do you hope to disciple?"}
          onClose={() => setAdding(null)}
          // Someone they hope for may become a disciple. The other way around there's nothing to choose.
          people={people.filter((person) => person !== me && !disciples.includes(person) && (adding === "disciple" || !hoped.includes(person)))}
          suggested={[
            ...(adding === "disciple" ? hoped : []),
            ...people.filter((person) => person !== me && !hoped.includes(person) && !disciplerOf(data, person.memberId)),
          ]}
          detail={whereTheyAre}
          onPick={add}
        />
      )}
      <ContactSheet
        person={messaging && { memberId: messaging.memberId, name: callName(messaging) }}
        about="meet"
        onClose={() => setMessaging(null)}
        onReached={(how) => messaging && void sayTalked(messaging, how)}
      />
    </div>
  )
}

function SectionTitle({ id, title, onAdd, addLabel }: { id: string; title: string; onAdd: () => void; addLabel: string }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={id} tabIndex={-1} className="title-lg outline-none">
        {title}
      </h2>
      <Button variant="outline" size="sm" onClick={onAdd} aria-haspopup="dialog" aria-label={addLabel}>
        Add someone
      </Button>
    </div>
  )
}

/** Dashed: it's a hope. One tap makes it real. */
function Hoped({ person, detail, onStart, onRemove }: { person: DisciplePerson; detail: string; onStart: () => void; onRemove: () => void }) {
  const name = callName(person)
  return (
    <li className="rounded-xl border-2 border-dashed border-foreground bg-card">
      <Link href={personHref(person.memberId, "disciples")} className="block rounded-[10px] px-3 pt-3 hover:text-accent">
        <PersonLine person={person} detail={detail} />
      </Link>
      <div className="flex items-center gap-2 px-3 pb-3 pt-2.5">
        <Button variant="outline" size="sm" onClick={onStart} aria-label={`Start: ${name} is your disciple from now on`}>
          Start
        </Button>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remove ${name} from this list`} className="ml-auto px-3">
          Remove
        </Button>
      </div>
    </li>
  )
}

/** Nobody yet. The one thing to do is to choose someone. */
function Beginning({ seed, waiting, onChoose }: { seed: string; waiting: number; onChoose: () => void }) {
  return (
    <section aria-labelledby="my-disciples" className="overflow-hidden rounded-2xl border-2 border-dashed border-foreground bg-card">
      <EventPrint seed={seed} width={360} height={84} pivotAt={[0.16, 1]} pivot={0.9} className="h-[5.25rem]" />
      <div className="px-5 pb-6 pt-5">
        <h2 id="my-disciples" className="title-xl">
          Who will you walk with?
        </h2>
        <p className="mt-2 text-[17px] text-muted-foreground">
          Start with one person. Meet when you can, read the Bible together, and pray for each other. The app remembers when you met and what to read next.
        </p>
        <Button size="lg" className="mt-5" onClick={onChoose} aria-haspopup="dialog">
          Choose someone
        </Button>
        {waiting > 0 && (
          <Button variant="link" className="mt-2 block whitespace-normal px-0 text-left text-[15px]" onClick={() => replaceInAddress("view", "everyone")}>
            {waiting === 1 ? "1 person doesn't" : `${waiting} people don't`} have a discipler yet
          </Button>
        )}
      </div>
    </section>
  )
}
