"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { MoreSheet } from "@/components/admin/follow-up/more-sheet"
import { PeopleList } from "@/components/admin/follow-up/people-list"
import { PersonCard } from "@/components/admin/follow-up/person-card"
import { useRecord } from "@/components/admin/follow-up/use-record"
import { WasThereSheet, type RecentEvent } from "@/components/admin/follow-up/was-there-sheet"
import { isWaiting } from "@/components/admin/follow-up/words"
import { callName } from "@/components/admin/person-line"
import { PageHeader } from "@/components/admin/shell"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Loading } from "@/components/ui/skeleton"
import type { CarePerson, FollowUpsResponse } from "@/lib/api-types"
import { messageOf } from "@/lib/api-client"
import { manilaDay } from "@/lib/manila"
import { toast } from "@/lib/toast"

/** Who to say hello to: new faces, and people we haven't seen in a while. */
export function FollowUp() {
  const { call } = useConsole()
  const { data, error, reload, setData } = useLeaderData<FollowUpsResponse>("/api/admin/follow-ups")
  const [open, setOpen] = useState<{ sheet: "message" | "more" | "was-there"; memberId: string } | null>(null)
  const unsureRef = useRef<HTMLDivElement>(null)
  const today = manilaDay()

  const show = useCallback(
    (memberId: string, latest: CarePerson["latest"]) =>
      setData((old) => {
        if (!old) return old
        const change = (people: CarePerson[]) => people.map((one) => (one.memberId === memberId ? { ...one, latest } : one))
        return { ...old, firstTimers: change(old.firstTimers), missing: change(old.missing), unsure: change(old.unsure) }
      }),
    [setData],
  )
  const record = useRecord(show)

  // The card that opened the sheet has gone, so the keyboard would be left nowhere.
  const unsureCount = data?.unsure.length ?? 0
  const lastCount = useRef(unsureCount)
  useEffect(() => {
    if (unsureCount < lastCount.current) unsureRef.current?.focus({ preventScroll: true })
    lastCount.current = unsureCount
  }, [unsureCount])

  async function addToEvent(person: CarePerson, event: RecentEvent) {
    const name = callName(person)
    const at = data!.unsure.indexOf(person)
    const others = (people: CarePerson[]) => people.filter((one) => one.memberId !== person.memberId)
    const putBack = () =>
      setData((old) => {
        if (!old) return old
        const rest = others(old.unsure)
        return { ...old, unsure: [...rest.slice(0, at), person, ...rest.slice(at)] }
      })

    setOpen(null)
    setData((old) => old && { ...old, unsure: others(old.unsure) })
    try {
      const mark = await call<{ already: boolean; attendanceId: string; attendedAt: string }>("/api/admin/checkin", {
        method: "POST",
        body: { eventId: event.id, memberId: person.memberId },
      })
      toast.success(`${name} added to ${event.name}`, {
        // If they were on the list already, taking them off isn't ours to undo.
        action: mark.already ? undefined : { label: "Undo", onClick: () => void undo(mark) },
      })
    } catch (failure) {
      putBack()
      toast.error(`${name} wasn't added to ${event.name}`, { description: messageOf(failure) })
    }

    async function undo({ attendanceId, attendedAt }: { attendanceId: string; attendedAt: string }) {
      try {
        await call(`/api/admin/checkin?${new URLSearchParams({ attendanceId, attendedAt })}`, { method: "DELETE" })
        putBack()
      } catch (failure) {
        toast.error(`${name} is still on the list for ${event.name}`, { description: messageOf(failure) })
      }
    }
  }

  function card(person: CarePerson) {
    const { memberId, kind } = person
    return (
      <PersonCard
        key={memberId}
        person={person}
        today={today}
        remembers={data!.enabled}
        onMessage={() => setOpen({ sheet: "message", memberId })}
        onRecord={(action) => record(person, action)}
        onMore={() => setOpen({ sheet: "more", memberId })}
        onWasThere={kind === "unsure" ? () => setOpen({ sheet: "was-there", memberId }) : undefined}
      />
    )
  }

  if (!data) {
    return (
      <>
        <PageHeader title="Kumustahin" />
        {error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading who to say hello to" rows={5} />}
      </>
    )
  }

  const { enabled, firstTimers, missing, unsure, recentEvents, completeLists } = data
  const waiting = [...firstTimers, ...missing].filter(isWaiting).length
  const nobody = firstTimers.length === 0 && missing.length === 0

  // Looked up fresh each time, so a sheet left open knows what was just tapped.
  const chosen = open ? [...firstTimers, ...missing, ...unsure].find((one) => one.memberId === open.memberId) : undefined
  const inSheet = (sheet: NonNullable<typeof open>["sheet"]) => (open?.sheet === sheet && chosen ? chosen : null)
  const messaging = inSheet("message")

  return (
    <>
      <PageHeader title="Kumustahin" />
      <div className="space-y-5">
        {error && <StaleNote message={error} onRetry={reload} />}
        {!nobody && (
          <p role="status" className="-mt-3 text-[17px] font-semibold text-muted-foreground">
            {waiting === 0
              ? "Everyone's been reached."
              : `${waiting} ${waiting === 1 ? "person" : "people"} to say hello to.`}
          </p>
        )}
        {!enabled && (
          <p className="rounded-lg bg-secondary px-3.5 py-3 text-[15px] font-semibold">
            The app can&apos;t remember who&apos;s been messaged yet. That starts after the database update. Until then, agree in
            your group chat who messages who.
          </p>
        )}
        {nobody && (
          <Empty
            title="Everyone's been reached."
            action={
              <Button asChild variant="outline">
                <Link href="/admin">See who has a birthday next</Link>
              </Button>
            }
          >
            New faces show up here after each event.
          </Empty>
        )}

        <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-2">
          {firstTimers.length > 0 && (
            <section aria-labelledby="new-faces">
              <h2 id="new-faces" className="title-lg">
                New faces
              </h2>
              <p className="mb-3 mt-0.5 text-[15px] text-muted-foreground">A hello within two days means the most.</p>
              <PeopleList people={firstTimers} card={card} />
            </section>
          )}

          <div className="space-y-8">
            {(missing.length > 0 || completeLists < 2) && (
              <section aria-labelledby="not-lately">
                <h2 id="not-lately" className="title-lg mb-3">
                  Haven&apos;t seen lately
                </h2>
                {missing.length > 0 ? (
                  <PeopleList people={missing} card={card} />
                ) : (
                  <p className="rounded-xl border-2 border-dashed border-border px-3.5 py-3 text-[15px]">
                    We can&apos;t tell yet. It takes two events in a row where the room was counted. Type how many people were
                    there when you close the door, and this fills in by itself.
                  </p>
                )}
              </section>
            )}

            {unsure.length > 0 && (
              <div ref={unsureRef} tabIndex={-1} className="outline-none">
                <Disclosure title="Not sure" detail={unsure.length} className="border-t-2 border-foreground pt-2">
                  <p className="mb-3 text-[15px] text-muted-foreground">
                    They aren&apos;t on the last few lists, but those lists were missing names, so they may well have been there.
                    If you remember seeing them, add them.
                  </p>
                  <PeopleList people={unsure} card={card} />
                </Disclosure>
              </div>
            )}
          </div>
        </div>

        <p className="border-t-2 border-disabled pt-4 text-[15px] text-muted-foreground">
          Worried about someone? Talk to the pastor or whoever handles safeguarding, in person, not in an app.
        </p>
      </div>

      <ContactSheet
        person={messaging && { memberId: messaging.memberId, name: callName(messaging) }}
        about={messaging?.kind === "first-timer" ? "welcome" : "missed"}
        onClose={() => setOpen(null)}
        onReached={() => messaging && enabled && record(messaging, "messaged")}
      />
      <MoreSheet
        person={inSheet("more")}
        today={today}
        remembers={enabled}
        onMessage={chosen?.kind === "unsure" ? () => setOpen({ sheet: "message", memberId: chosen.memberId }) : undefined}
        onRecord={(action) => chosen && record(chosen, action)}
        onClose={() => setOpen(null)}
      />
      <WasThereSheet
        person={inSheet("was-there")}
        events={recentEvents}
        today={today}
        onChoose={(event) => chosen && void addToEvent(chosen, event)}
        onClose={() => setOpen(null)}
      />
    </>
  )
}
