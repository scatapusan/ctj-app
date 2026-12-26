"use client"

import { useState } from "react"
import { useConsole } from "@/components/admin/console"
import { mayChange, personIn } from "@/components/admin/disciples/changes"
import { MetRow } from "@/components/admin/disciples/met-row"
import { theNames } from "@/components/admin/disciples/words"
import { Button } from "@/components/ui/button"
import type { DisciplesResponse, Lifeline, Met } from "@/lib/api-types"
import { whatTheyRead } from "@/lib/discipling-rules"
import { shortDay, weekday } from "@/lib/manila"

const AT_FIRST = 4

/** Every time a Lifeline met: the day, what they read, who was there. */
export function PastMeetings({ lifeline, data, onChange }: { lifeline: Lifeline & { met: Met[] }; data: DisciplesResponse; onChange: (met: Met) => void }) {
  const leader = useConsole()
  const [all, setAll] = useState(false)
  const { met } = lifeline
  return (
    <section aria-labelledby="past">
      <h2 id="past" tabIndex={-1} className="title-lg mb-2.5 outline-none">
        When you met
      </h2>
      {met.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-[15px] text-muted-foreground">
          No record yet. After you meet, tap We met. It takes a few seconds, and this page fills up.
        </p>
      ) : (
        <ul className="panel divide-y-2 divide-muted overflow-hidden">
          {(all ? met : met.slice(0, AT_FIRST)).map((one) => {
            const day = shortDay(one.day, data.today)
            return (
              <li key={one.id} className="px-3.5 py-3">
                <MetRow
                  day={`${weekday(one.day, "short")}, ${day}`}
                  study={data.studies.find(({ id }) => id === one.studyId)}
                  passage={whatTheyRead(one, data.studies)}
                  under={theNames(one.people.flatMap((id) => personIn(data, id) ?? []))}
                  action={
                    mayChange(one, leader) && (
                      <Button variant="link" size="sm" className="-my-2 shrink-0 px-1" onClick={() => onChange(one)} aria-haspopup="dialog" aria-label={`Change ${day}`}>
                        Change
                      </Button>
                    )
                  }
                />
              </li>
            )
          })}
        </ul>
      )}
      {met.length > AT_FIRST && !all && (
        <Button variant="ghost" size="sm" className="-ml-1 mt-1 px-2 underline underline-offset-4" onClick={() => setAll(true)}>
          Show earlier ones
        </Button>
      )}
    </section>
  )
}
