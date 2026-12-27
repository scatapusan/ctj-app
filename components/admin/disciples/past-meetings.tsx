"use client"

import { useCallback, useState } from "react"
import { useConsole } from "@/components/admin/console"
import { mayChange, newestFirst, personIn } from "@/components/admin/disciples/changes"
import { MetRow } from "@/components/admin/disciples/met-row"
import { theNames, youOrThey } from "@/components/admin/disciples/words"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api-client"
import type { DisciplesResponse, LifelineWithMeetings, Met } from "@/lib/api-types"
import { whatTheyRead } from "@/lib/discipling-rules"
import { shortDay, weekday } from "@/lib/manila"

const AT_FIRST = 4
const MORE = 12

/**
 * Every time a Lifeline met. The page comes with the latest ones, and the rest is
 * asked for when somebody looks further back. `tell` is for useWeMet: one of them
 * may be changed from here, or put back.
 */
export function useMeetings({ id, met, earlier }: LifelineWithMeetings) {
  const { call } = useConsole()
  const [all, setAll] = useState<Met[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tell = useCallback(
    (meetingId: string, now: Met | null) =>
      setAll((known) => known && [...known.filter((one) => one.id !== meetingId), ...(now?.lifelineId === id ? [now] : [])]),
    [id],
  )

  /** Whether they're here now. */
  async function load(): Promise<boolean> {
    setLoading(true)
    setError(null)
    try {
      setAll((await call<{ met: Met[] }>(`/api/admin/lifelines/${id}`)).met)
      return true
    } catch (failure) {
      setError(messageOf(failure))
      return false
    } finally {
      setLoading(false)
    }
  }

  const known = new Set(met.map((one) => one.id))
  return {
    met: all ? [...met, ...all.filter((one) => !known.has(one.id))].sort(newestFirst) : met,
    /** There are more on file than these. */
    more: earlier && !all,
    loading,
    error,
    load,
    tell,
  }
}

/** The day, what they read, who was there. */
export function PastMeetings({
  lifeline,
  meetings: { met, more, loading, error, load },
  data,
  onChange,
}: {
  lifeline: LifelineWithMeetings
  meetings: ReturnType<typeof useMeetings>
  data: DisciplesResponse
  onChange: (met: Met) => void
}) {
  const leader = useConsole()
  const who = youOrThey(lifeline, leader.memberId)
  const [count, setCount] = useState(AT_FIRST)
  async function showMore() {
    if (count < met.length || (await load())) setCount(count + MORE)
  }
  return (
    <section aria-labelledby="past">
      <h2 id="past" tabIndex={-1} className="title-lg mb-2.5 outline-none">
        When {who} met
      </h2>
      {met.length === 0 ? (
        <p className="rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-[0.9375rem] text-muted-foreground">
          {who === "you"
            ? "No record yet. After you meet, tap We met. It takes a few seconds, and this page fills up."
            : "No record yet. After they meet, whoever leads it taps We met, and this page fills up."}
        </p>
      ) : (
        <ul className="panel divide-y-2 divide-muted overflow-hidden">
          {met.slice(0, count).map((one) => {
            const day = shortDay(one.day, data.today)
            return (
              <li key={one.id} className="px-3.5 py-3">
                <MetRow
                  day={`${weekday(one.day, "short")}, ${day}`}
                  study={data.studies.find(({ id }) => id === one.studyId)}
                  passage={whatTheyRead(one, data.studies)}
                  under={theNames(one.people.flatMap((id) => personIn(data, id) ?? []))}
                  action={
                    mayChange(one, leader, lifeline) && (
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
      {error && (
        <p role="alert" className="mt-2.5 px-1 text-[0.9375rem] font-bold text-destructive">
          {error}
        </p>
      )}
      {(count < met.length || more) && (
        <Button variant="ghost" size="sm" className="-ml-1 mt-1 px-2 underline underline-offset-4" busy={loading} busyLabel="Loading" onClick={() => void showMore()}>
          Show earlier ones
        </Button>
      )}
    </section>
  )
}
