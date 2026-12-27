"use client"

import { useState } from "react"
import Link from "next/link"
import { Chevron } from "@/components/admin/person-line"
import { EventPrint } from "@/components/brand/event-print"
import { WalkStrip } from "@/components/brand/year-strip"
import { Button } from "@/components/ui/button"
import type { PersonDetail } from "@/lib/api-types"
import { addDays, manilaDay, shortDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

type Entry = PersonDetail["attendance"][number]

const AT_FIRST = 5

/** What they've come to, with sign-ups kept apart: signing up is not coming. */
export function TheirYear({ detail }: { detail: PersonDetail }) {
  const { year, attendance, member } = detail
  const [all, setAll] = useState(false)
  const today = manilaDay()

  // Dashed is a question about one evening. It means nothing for an event that
  // is still going on, or one from before we knew them.
  const joined = addDays(manilaDay(member.created_at), -1)
  const points = year.filter((event) => event.came || (event.day < today && event.day >= joined))

  const newestFirst = [...attendance].sort((a, b) => b.day.localeCompare(a.day))
  const came = newestFirst.filter((entry) => entry.state === "attended")
  const signedUp = newestFirst.filter((entry) => entry.state === "registered")

  return (
    <section aria-labelledby="their-year" className="panel p-4 sm:p-5">
      <h2 id="their-year" className="title-lg">
        Their year
      </h2>
      {points.length > 0 && (
        <>
          <WalkStrip points={points} today={today} className="mt-4" />
          {points.some((event) => !event.came) && (
            <p className="mt-3 text-sm text-muted-foreground">
              Dashed: there was an event and they aren&apos;t on the list. They may still have been there.
            </p>
          )}
        </>
      )}

      {came.length > 0 ? (
        <div className={cn(points.length > 0 && "mt-5 border-t-2 border-muted pt-4")}>
          <h3 className="title-md">
            Came to <span className="tabular-nums text-muted-foreground">{came.length}</span>
          </h3>
          <ul className="mt-1">
            {(all ? came : came.slice(0, AT_FIRST)).map((entry) => (
              <EventLine key={entry.attendanceId} entry={entry} today={today} />
            ))}
          </ul>
          {came.length > AT_FIRST && !all && (
            <Button variant="ghost" size="sm" className="-ml-2 mt-1 px-2 underline underline-offset-4" onClick={() => setAll(true)}>
              Show all {came.length}
            </Button>
          )}
        </div>
      ) : (
        <p className={cn("text-[0.9375rem] text-muted-foreground", points.length > 0 ? "mt-4" : "mt-1")}>
          No events yet. When they check in at the door, it shows here.
        </p>
      )}

      {signedUp.length > 0 && (
        <div className="mt-4 border-t-2 border-muted pt-4">
          <h3 className="title-md">
            Signed up <span className="tabular-nums text-muted-foreground">{signedUp.length}</span>
          </h3>
          <ul className="mt-1">
            {signedUp.map((entry) => (
              <EventLine key={entry.attendanceId} entry={entry} today={today} />
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function EventLine({ entry, today }: { entry: Entry; today: string }) {
  const attended = entry.state === "attended"
  return (
    <li>
      <Link
        href={`/admin/events/${entry.eventId}`}
        prefetch={false}
        className="-mx-2 flex min-h-14 items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-secondary"
      >
        <span
          aria-hidden="true"
          className={cn("size-10 shrink-0 overflow-hidden rounded-lg border-2 border-foreground", !attended && "border-dashed")}
        >
          {attended && <EventPrint seed={entry.eventId} width={40} height={40} tile={11} pivot={0.62} className="h-full" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 font-extrabold leading-tight">{entry.eventName}</span>
          <span className="block text-sm text-muted-foreground">
            {shortDay(entry.day, today)}
            {!attended && entry.day < today && ", not marked as here"}
          </span>
        </span>
        <Chevron />
      </Link>
    </li>
  )
}
