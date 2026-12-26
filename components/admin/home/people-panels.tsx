"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { whoHasIt, whyThemShort } from "@/components/admin/follow-up/words"
import { callName, Chevron, PersonLine } from "@/components/admin/person-line"
import { Tag } from "@/components/ui/tag"
import type { BirthdayItem, CarePerson, HomeResponse, PersonBrief } from "@/lib/api-types"
import { relativeDay, shortDay } from "@/lib/manila"

function PersonButton({
  person,
  label,
  detail,
  tags,
  lines,
  onClick,
}: {
  person: PersonBrief
  label: string
  detail?: React.ReactNode
  tags?: React.ReactNode
  /** Under the name, for what won't fit beside the tag on a phone. */
  lines?: React.ReactNode
  onClick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        aria-haspopup="dialog"
        className="block w-full px-4 py-3 hover:bg-secondary"
      >
        <span className="sr-only">{label} </span>
        <PersonLine person={person} detail={detail} tags={tags} end={<Chevron />} />
        {lines && <span className="mt-1 block pl-14 text-left text-sm">{lines}</span>}
      </button>
    </li>
  )
}

const rows = "divide-y-2 divide-disabled border-t-2 border-disabled"

/** Up to three people still waiting for a message. */
export function SayHello({
  waiting,
  people,
  today,
  onMessage,
}: HomeResponse["followUps"] & { today: string; onMessage: (person: CarePerson) => void }) {
  return (
    <section aria-labelledby="say-hello" className="panel overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-2">
        <h2 id="say-hello" className="title-lg">
          Follow-ups
        </h2>
        <Link href="/admin/follow-up" className="link inline-flex min-h-11 items-center text-[15px]">
          {waiting > people.length ? `See all ${waiting}` : "See all"}
        </Link>
      </div>
      <ul className={rows}>
        {people.map((person) => (
          <PersonButton
            key={person.memberId}
            person={person}
            label="Message"
            onClick={() => onMessage(person)}
            detail={whyThemShort(person, today)}
            lines={
              (person.invitedBy || person.latest) && (
                <>
                  {person.invitedBy && <span className="block text-muted-foreground">Invited by {person.invitedBy}</span>}
                  {person.latest && <span className="block font-bold">{whoHasIt(person.latest, today)}</span>}
                </>
              )
            }
          />
        ))}
      </ul>
    </section>
  )
}

const FIRST = 4

/** 'Tomorrow', 'Dec 30, in 5 days', 'Jan 14'. */
function birthdayDay({ day, inDays }: BirthdayItem, today: string): string {
  // Always within two months, so the year would only be noise in January.
  const date = shortDay(day, day)
  if (inDays === 1) return "Tomorrow"
  return inDays <= 7 ? `${date}, ${relativeDay(day, today)}` : date
}

const TURNING = {
  18: "Turning 18: you can message them directly after that",
  23: "Turning 23, moving to YA",
}

/** Who to greet between now and the next time everyone is together. */
export function Birthdays({
  until,
  untilEvent,
  people,
  today,
  onGreet,
}: HomeResponse["birthdays"] & { today: string; onGreet: (person: BirthdayItem) => void }) {
  const [all, setAll] = useState(false)
  // Hiding one or two behind a button would save nothing.
  const shown = all || people.length <= FIRST + 2 ? people : people.slice(0, FIRST)

  // The button goes away with the tap, so the cursor goes on to the first new name.
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    if (all) list.current?.children[FIRST]?.querySelector("button")?.focus()
  }, [all])

  return (
    <section aria-labelledby="birthdays" className="panel overflow-hidden">
      <div className="px-4 py-3">
        <h2 id="birthdays" className="title-lg">
          Birthdays
        </h2>
        <p className="text-[15px] text-muted-foreground">
          {untilEvent ? `Greet them at ${untilEvent}, ${shortDay(until, until)}` : `Until ${shortDay(until, until)}`}
        </p>
      </div>
      <ul ref={list} className={rows}>
        {shown.map((person) => (
          <PersonButton
            key={person.memberId}
            person={person}
            label={`Greet ${callName(person)}:`}
            onClick={() => onGreet(person)}
            tags={person.inDays === 0 && <Tag tone="new">Today</Tag>}
            detail={person.inDays > 0 && birthdayDay(person, today)}
            lines={person.turning && TURNING[person.turning]}
          />
        ))}
      </ul>
      {shown.length < people.length && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="min-h-12 w-full border-t-2 border-disabled px-4 text-left text-[15px] font-bold text-accent underline underline-offset-[3px] hover:bg-secondary"
        >
          Show all {people.length}
        </button>
      )}
    </section>
  )
}
