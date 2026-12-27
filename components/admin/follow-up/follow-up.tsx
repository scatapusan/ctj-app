"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { ContactSheet } from "@/components/admin/contact-sheet"
import { disciplerOf, lifelinesOf, personIn } from "@/components/admin/disciples/changes"
import { LifelineFor } from "@/components/admin/disciples/choose"
import { useDisciples } from "@/components/admin/disciples/use-disciples"
import { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { useLinks } from "@/components/admin/disciples/use-links"
import { MoreSheet } from "@/components/admin/follow-up/more-sheet"
import { PeopleList } from "@/components/admin/follow-up/people-list"
import { PersonCard } from "@/components/admin/follow-up/person-card"
import { useRecord } from "@/components/admin/follow-up/use-record"
import { WasThereSheet, type RecentEvent } from "@/components/admin/follow-up/was-there-sheet"
import { whoHasIt } from "@/components/admin/follow-up/words"
import { callName } from "@/components/admin/person-line"
import { PageHeader } from "@/components/admin/shell"
import { useHearTalks, useSay } from "@/components/admin/talking"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Loading } from "@/components/ui/skeleton"
import { SteadyTaps } from "@/components/ui/steady-taps"
import type { CarePerson, FollowUpAction, FollowUpsResponse } from "@/lib/api-types"
import { messageOf } from "@/lib/api-client"
import { isWaiting, ME } from "@/lib/follow-ups"
import { manilaDay } from "@/lib/manila"
import { toast } from "@/lib/toast"

/** Who to say hello to: new faces, and people we haven't seen in a while. */
export function FollowUp() {
  const router = useRouter()
  const { call, memberId: me } = useConsole()
  // Kept fresh, or two leaders working through it both message the same person.
  const { data, error, reload, setData } = useLeaderData<FollowUpsResponse>("/api/admin/follow-ups", { refreshMs: 60_000 })
  const [open, setOpen] = useState<{ sheet: "message" | "more" | "was-there" | "lifeline"; person: CarePerson } | null>(null)
  /** Whose card was tapped last, to say what happened to someone who can't see it. */
  const [tapped, setTapped] = useState<string | null>(null)
  const unsureRef = useRef<HTMLDivElement>(null)
  // Who walks with them already, and a way to give them someone. The list doesn't wait for it.
  const disciples = useDisciples()
  const links = useLinks(disciples)
  const changeLifeline = useLifelines(disciples)
  const everyone = disciples.data?.enabled ? disciples.data : null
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
  // A call isn't one of the taps here, but whoever got one has been reached.
  const say = useSay()
  const before = useRef(new Map<string, CarePerson["latest"]>())
  useHearTalks({
    noted: ({ id, person: { memberId }, how, day }) => {
      const now = [...(data?.firstTimers ?? []), ...(data?.missing ?? []), ...(data?.unsure ?? [])].find((one) => one.memberId === memberId)
      if (!now || day !== manilaDay()) return
      if (!before.current.has(id)) before.current.set(id, now.latest)
      setTapped(memberId)
      show(memberId, { action: how, by: ME, at: new Date().toISOString() })
    },
    gone: ({ id, person: { memberId } }) => {
      if (before.current.has(id)) show(memberId, before.current.get(id)!)
      // It was noted on another page, so what came before it only the server knows. It's told in a moment.
      else setTimeout(() => void reload(), 700)
    },
  })

  function tap(person: CarePerson, action: FollowUpAction) {
    setTapped(person.memberId)
    return record(person, action)
  }

  /** 'Hannah disciples them, and they're in Parang Lifeline.' */
  function company({ memberId }: CarePerson): string | undefined {
    if (!everyone) return
    const discipler = disciplerOf(everyone, memberId)
    const [lifeline] = lifelinesOf(everyone.lifelines, memberId)
    const parts = [
      discipler && (discipler.memberId === me ? "You disciple them" : `${discipler.firstName} ${discipler.lastName} disciples them`),
      lifeline && `${discipler ? "they're" : "They're"} in ${lifeline.name}`,
    ].filter(Boolean)
    return parts.length > 0 ? `${parts.join(", and ")}.` : undefined
  }

  /** Someone to walk with is the best end to a hello. Undo takes both back, so they wait for whoever they waited for before. */
  async function endWith(person: CarePerson, action: FollowUpAction, save: (onUndone: () => void) => Promise<boolean>) {
    setOpen(null)
    let untap = () => {}
    if (await save(() => untap())) untap = tap(person, action)
  }

  // The card they answered on has gone, so the keyboard would be left nowhere.
  const answered = useRef(false)
  useEffect(() => {
    if (answered.current) unsureRef.current?.focus({ preventScroll: true })
    answered.current = false
  }, [data?.unsure])

  async function addToEvent(person: CarePerson, event: RecentEvent) {
    const name = callName(person)
    const at = Math.max(0, data!.unsure.indexOf(person))
    const others = (people: CarePerson[]) => people.filter((one) => one.memberId !== person.memberId)
    const putBack = () =>
      setData((old) => {
        if (!old) return old
        const rest = others(old.unsure)
        return { ...old, unsure: [...rest.slice(0, at), person, ...rest.slice(at)] }
      })

    setOpen(null)
    answered.current = true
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
        toast.success(`${name} is off the list for ${event.name} again`)
      } catch (failure) {
        toast.error(`${name} is still on the list for ${event.name}`, { description: messageOf(failure) })
      }
    }
  }

  function card(person: CarePerson) {
    return (
      <PersonCard
        key={person.memberId}
        person={person}
        today={today}
        company={company(person)}
        remembers={data!.enabled}
        onMessage={() => setOpen({ sheet: "message", person })}
        onRecord={(action) => tap(person, action)}
        onMore={() => setOpen({ sheet: "more", person })}
        onWasThere={person.kind === "unsure" ? () => setOpen({ sheet: "was-there", person }) : undefined}
      />
    )
  }

  if (!data) {
    return (
      <>
        <PageHeader title="Follow-ups" />
        {error ? <LoadError message={error} onRetry={reload} /> : <Loading label="Loading who to say hello to" rows={5} />}
      </>
    )
  }

  const { enabled, firstTimers, missing, unsure, recentEvents, completeLists } = data
  const waiting = [...firstTimers, ...missing].filter(isWaiting).length
  const nobody = firstTimers.length === 0 && missing.length === 0
  const find = (memberId: string | null) => [...firstTimers, ...missing, ...unsure].find((one) => one.memberId === memberId)

  // Read from the card, so a tap that couldn't be saved isn't left standing here.
  const about = find(tapped)
  const said = about?.latest?.by === ME ? `${callName(about)}: ${whoHasIt(about.latest, today)}` : ""

  // Looked up fresh each time, so a sheet left open knows what was just tapped. It
  // stays open when a refresh has taken them off the list: someone is reading it.
  const chosen = open && (find(open.person.memberId) ?? open.person)
  const inSheet = (sheet: NonNullable<typeof open>["sheet"]) => (open?.sheet === sheet ? chosen : null)
  const messaging = inSheet("message")
  const putting = inSheet("lifeline")
  const known = chosen && everyone && personIn(everyone, chosen.memberId)

  return (
    // "Not now", tapped twice, must not also say "I'll say hello" on the card under the sheet.
    <SteadyTaps>
      <PageHeader title="Follow-ups" />
      <p role="status" className="sr-only">
        {said}
      </p>
      <div className="space-y-5">
        {error && <StaleNote message={error} onRetry={reload} />}
        {!nobody && (
          <p role="status" className="-mt-3 text-[1.0625rem] font-semibold text-muted-foreground">
            {waiting === 0
              ? "Everyone's been reached."
              : `${waiting} ${waiting === 1 ? "person" : "people"} to say hello to.`}
          </p>
        )}
        {!enabled && (
          <p className="rounded-lg bg-secondary px-3.5 py-3 text-[0.9375rem] font-semibold">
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
              <p className="mb-3 mt-0.5 text-[0.9375rem] text-muted-foreground">A hello within two days means the most.</p>
              <PeopleList people={firstTimers} card={card} />
            </section>
          )}

          <div className="space-y-8">
            {/* Before the database update a headcount can't be saved, so there is nothing to promise. */}
            {(missing.length > 0 || (enabled && completeLists < 2)) && (
              <section aria-labelledby="not-lately">
                <h2 id="not-lately" className="title-lg mb-3">
                  Not seen lately
                </h2>
                {missing.length > 0 ? (
                  <PeopleList people={missing} card={card} />
                ) : (
                  <p className="rounded-xl border-2 border-dashed border-border px-3.5 py-3 text-[0.9375rem]">
                    We can&apos;t tell yet. It takes two events in a row where someone counted the room and the list nearly
                    matched it. Count before people start going home, and this fills in by itself.
                  </p>
                )}
              </section>
            )}

            {unsure.length > 0 && (
              <div ref={unsureRef} tabIndex={-1} className="outline-none">
                <Disclosure title="Not sure" detail={unsure.length} className="border-t-2 border-foreground pt-2">
                  <p className="mb-3 text-[0.9375rem] text-muted-foreground">
                    They aren&apos;t on the last few lists, but we can&apos;t be sure those lists had everyone, so they may well
                    have been there. If you remember seeing them, add them.
                  </p>
                  <PeopleList people={unsure} card={card} />
                </Disclosure>
              </div>
            )}
          </div>
        </div>

        <p className="border-t-2 border-disabled pt-4 text-[0.9375rem] text-muted-foreground">
          Worried about someone&apos;s safety? Talk to the pastor, or whoever is in charge of child protection, in person, not in
          an app.
        </p>
      </div>

      <ContactSheet
        person={messaging && { memberId: messaging.memberId, name: callName(messaging) }}
        about={messaging?.kind === "first-timer" ? "welcome" : "missed"}
        onClose={() => setOpen(null)}
        onReached={(how) => {
          if (!messaging) return
          if (how === "called") void say(messaging, how)
          else if (enabled) tap(messaging, how)
        }}
      />
      <MoreSheet
        person={inSheet("more")}
        today={today}
        remembers={enabled}
        onMessage={chosen?.kind === "unsure" ? () => setOpen({ sheet: "message", person: chosen }) : undefined}
        onDisciple={
          known && !disciplerOf(everyone, known.memberId)
            ? () => void endWith(chosen, "disciples", (onUndone) => links.give(personIn(everyone, me)!, known, { onUndone }))
            : undefined
        }
        onLifeline={known && lifelinesOf(everyone.lifelines, known.memberId).length === 0 ? () => setOpen({ sheet: "lifeline", person: chosen }) : undefined}
        onRecord={(action) => chosen && tap(chosen, action)}
        onClose={() => setOpen(null)}
      />
      {putting && known && (
        <LifelineFor
          data={everyone}
          person={known}
          onClose={() => setOpen(null)}
          onStart={() => router.push("/admin/disciples?view=lifelines")}
          onPick={(lifeline) => {
            const joining = { join: [{ memberId: known.memberId, role: "member" as const }] }
            const said = `${callName(known)} is in ${lifeline.name} now`
            void endWith(putting, "lifeline", (onUndone) => changeLifeline(lifeline, joining, said, onUndone))
          }}
        />
      )}
      {links.confirmDialog}
      <WasThereSheet
        person={inSheet("was-there")}
        events={recentEvents}
        today={today}
        onChoose={(event) => chosen && void addToEvent(chosen, event)}
        onClose={() => setOpen(null)}
      />
    </SteadyTaps>
  )
}
