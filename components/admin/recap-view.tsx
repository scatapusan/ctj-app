import Link from "next/link"
import { callName, Chevron, PersonLine } from "@/components/admin/person-line"
import { CopyText } from "@/components/ui/copy-text"
import type { PersonBrief, Recap } from "@/lib/api-types"
import { recapForGroup, recapForLeaders } from "@/lib/event-texts"
import { daysBetween } from "@/lib/manila"
import { cn } from "@/lib/utils"

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

function People({ title, note, people }: { title: string; note?: string; people: PersonBrief[] }) {
  if (people.length === 0) return null
  return (
    <section>
      <h3 className="title-md">
        {title} <span className="tabular-nums text-muted-foreground">{people.length}</span>
      </h3>
      {note && <p className="text-[0.9375rem] text-muted-foreground">{note}</p>}
      <ul className="mt-2.5 divide-y-2 divide-muted">
        {people.map((person) => (
          <li key={person.memberId}>
            <Link href={`/admin/members/${person.memberId}`} className="-mx-2 flex min-h-16 items-center rounded-lg px-2 py-2 hover:bg-muted">
              <PersonLine person={person} className="flex-1" end={<Chevron />} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/**
 * How it went, in the order a leader needs it: how many, who to say hello to,
 * and the message to post. No percentages, no arrows, no "down 12 from last
 * month": it gets read out in a room with the people it is about.
 */
export function RecapView({ recap, today, className }: { recap: Recap; today: string; className?: string }) {
  const { event, youth, ya, kids, noBirthday, firstTimers, cameBack, birthdays, noGuardian, next } = recap
  const recent = daysBetween(event.day, today) <= 7
  const numbers = {
    day: event.day,
    today,
    attended: event.attended,
    headcount: event.headcount,
    firstTimers: firstTimers.map(callName),
    next,
  }
  const groups = [
    youth && `${youth} Youth`,
    ya && `${ya} YA`,
    kids && `${kids} under 12`,
    noBirthday && `${noBirthday} with no birthday saved`,
  ].filter(Boolean)

  if (event.attended === 0) {
    return <p className={cn("text-muted-foreground", className)}>Nobody is on this list yet.</p>
  }
  return (
    <div className={cn("space-y-7", className)}>
      <div>
        <p className="title-lg">
          {event.headcount !== null && event.headcount !== event.attended
            ? `${event.headcount} in the room, ${event.attended} on the list`
            : `${plural(event.attended, "person", "people")} came`}
        </p>
        <p className="mt-0.5 text-muted-foreground">{groups.join(", ")}</p>
      </div>
      <People title="First time" note={recent ? "Say thank you in the next day or two." : undefined} people={firstTimers} />
      <People title="Came back" note="They hadn't been on the list for two events or more." people={cameBack} />
      <People title="Birthdays" note="Since the last event, or on the day." people={birthdays} />
      {noGuardian > 0 && (
        <p className="rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem]">
          <strong className="font-extrabold">{plural(noGuardian, "person", "people")}</strong> under 18, or with no birthday saved,{" "}
          {noGuardian === 1 ? "has" : "have"} no parent or guardian on file. Ask them next time.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <CopyText title="For the group chat" note="Numbers only, no names." text={recapForGroup(numbers)} />
        <CopyText title="For the leaders' chat" note="Has first names, so keep it among leaders." text={recapForLeaders(numbers)} />
      </div>
    </div>
  )
}
