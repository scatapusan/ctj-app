"use client"

import { useState } from "react"
import Link from "next/link"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { mayChange, personIn, readingOf } from "@/components/admin/disciples/changes"
import { WhenPlate } from "@/components/admin/disciples/lifeline-card"
import { AddPeople, PersonInLifeline } from "@/components/admin/disciples/lifeline-people"
import { ChangeLifeline } from "@/components/admin/disciples/lifeline-form"
import { leadHref, LessonLine, PickLesson, studyHref } from "@/components/admin/disciples/lesson"
import { NeedsUpdate } from "@/components/admin/disciples/needs-update"
import { PastMeetings, useMeetings } from "@/components/admin/disciples/past-meetings"
import { useDisciples } from "@/components/admin/disciples/use-disciples"
import { useFocusAfter } from "@/components/admin/disciples/use-focus-after"
import { useLifelines } from "@/components/admin/disciples/use-lifelines"
import { useWeMet } from "@/components/admin/disciples/use-we-met"
import { byName, howManyThere, onDay, whenRead, whoLeads, youOrThey } from "@/components/admin/disciples/words"
import { Chevron, PersonLine } from "@/components/admin/person-line"
import { BackLink, PageHeader } from "@/components/admin/shell"
import { EventPrint } from "@/components/brand/event-print"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { PassageName } from "@/components/public/study/passage-name"
import { Button } from "@/components/ui/button"
import { CopyText } from "@/components/ui/copy-text"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Sheet } from "@/components/ui/sheet"
import { Loading, Skeleton } from "@/components/ui/skeleton"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { Tag } from "@/components/ui/tag"
import type { DisciplePerson, DisciplesResponse, Lifeline, LifelineWithMeetings } from "@/lib/api-types"
import { leads, lifelineInvite, meetsOn, nextMeets, ROLES, whatTheyRead } from "@/lib/discipling-rules"
import { addDays } from "@/lib/manila"

const BACK = { href: "/admin/disciples?view=lifelines", label: "Lifelines" }

/** One Lifeline: when, where, what you're reading, who's in it, and every time you met. */
export function LifelinePage({ id, origin }: { id: string; origin: string }) {
  const disciples = useDisciples()
  const { data, error, reload } = disciples
  const lifeline = data?.lifelines.find((one) => one.id === id)

  if (!data) {
    return (
      <>
        <BackLink {...BACK} />
        <h1 className="sr-only">Lifeline</h1>
        {error ? <LoadError message={error} onRetry={reload} /> : <PageLoading />}
      </>
    )
  }
  if (!data.enabled) {
    return (
      <>
        <PageHeader title="Lifelines" back={BACK} />
        <NeedsUpdate />
      </>
    )
  }
  if (!lifeline) {
    return (
      <>
        <PageHeader title="Not on file" back={BACK} />
        <Empty
          title="This Lifeline is no longer on file"
          action={
            <Button asChild variant="outline" size="sm">
              <Link href={BACK.href}>See all Lifelines</Link>
            </Button>
          }
        />
      </>
    )
  }
  return (
    <>
      <BackLink {...BACK} />
      {error && (
        <div className="mb-4">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      <OneLifeline lifeline={lifeline} data={data} origin={origin} disciples={disciples} />
    </>
  )
}

function OneLifeline({
  lifeline,
  data,
  origin,
  disciples,
}: {
  lifeline: LifelineWithMeetings
  data: DisciplesResponse
  origin: string
  disciples: ReturnType<typeof useDisciples>
}) {
  const leader = useConsole()
  const meetings = useMeetings(lifeline)
  const weMet = useWeMet(disciples, meetings.tell)
  const save = useLifelines(disciples)
  const { confirm, confirmDialog } = useConfirm()
  const [open, setOpen] = useState<"change" | "reading" | "add" | null>(null)
  const [person, setPerson] = useState<DisciplePerson | null>(null)
  const focusAfter = useFocusAfter(data)

  const { today, studies } = data
  const { active, met, name } = lifeline
  const who = youOrThey(lifeline, leader.memberId)
  const subject = who === "you" ? "You" : "They"
  const readOn = (studyId: string) => whenRead(studyId, lifeline, { today, me: leader.memberId })
  const tonight = met.find((one) => one.day === today)
  const read = tonight && whatTheyRead(tonight, studies)
  const people = whoIsInIt(lifeline, data)
  const { study, own } = readingOf(lifeline, data)
  // Once today's is on file, the message is about the next one.
  const next = nextMeets(lifeline, tonight ? addDays(today, 1) : today)
  const isToday = active && meetsOn(lifeline, today)
  // Only whoever leads it. Until the others are in it there's nobody to meet with, or to send anything to.
  const nobodyYet = active && people.length < 2

  async function close() {
    const sure = await confirm({
      title: `Close ${name}?`,
      body: `It goes off everyone's lists. Who was in it and when ${who} met stay on file, and you can open it again.`,
      confirmLabel: "Close it",
      cancelLabel: "Keep it open",
      tone: "default",
    })
    if (sure) void save(lifeline, { active: false }, `${name} is closed`)
  }

  return (
    <div className="grid items-start gap-x-8 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="min-w-0 space-y-8">
        <header className="panel overflow-hidden">
          <div className="relative">
            <EventPrint seed={lifeline.id} width={480} height={150} pivotAt={[0.84, 0.16]} className="h-[7.5rem] border-b-2 border-foreground sm:h-36" />
            <WhenPlate {...lifeline} isToday={isToday} />
          </div>
          <div className="px-4 pb-5 pt-4 sm:px-5">
            {!active && <Tag className="mb-1.5">Closed</Tag>}
            <h1 className="title-xl break-words">{name}</h1>
            {lifeline.place && <p className="mt-1.5 font-semibold text-muted-foreground">{lifeline.place}</p>}
            <p className="mt-1 font-bold">{whoLeads(lifeline, data)}</p>
            {active && (
              <Button variant="link" size="sm" className="px-0" onClick={() => setOpen("change")} aria-haspopup="dialog">
                Change when and where
              </Button>
            )}
            {tonight && (
              <p className="mt-1.5 text-[1.0625rem] font-bold">
                {subject} met today. {howManyThere(tonight.people.length)}
                {read && (
                  <>
                    , and {who} read <PassageName passage={read} />
                  </>
                )}
                .
              </p>
            )}
            <div className="mt-3">
              {!active ? (
                <Button size="lg" className="w-full sm:w-auto sm:px-10" onClick={() => void save(lifeline, { active: true }, `${name} is open again`)}>
                  Open it again
                </Button>
              ) : nobodyYet ? (
                <>
                  <p className="mb-3 text-[1.0625rem]">Who comes to it? Add them first. Then you can record when {who} meet.</p>
                  <Button size="lg" className="w-full sm:w-auto sm:px-12" onClick={() => setOpen("add")} aria-haspopup="dialog">
                    Add people
                  </Button>
                </>
              ) : tonight ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  {mayChange(tonight, leader, lifeline) && (
                    <Button variant="outline" onClick={() => weMet.open({ earlier: tonight })} aria-haspopup="dialog">
                      Change who was there
                    </Button>
                  )}
                  <Button variant="link" size="sm" className="px-0" onClick={() => weMet.open({ lifelineId: lifeline.id })} aria-haspopup="dialog">
                    Record another day
                  </Button>
                </div>
              ) : (
                <Button size="lg" className="w-full sm:w-auto sm:px-12" onClick={() => weMet.open({ lifelineId: lifeline.id })} aria-haspopup="dialog">
                  We met
                </Button>
              )}
            </div>
          </div>
        </header>

        {active && !nobodyYet && (
          <section aria-labelledby="reading">
            <div className="mb-2.5 flex items-center justify-between gap-3">
              <h2 id="reading" className="title-lg">
                What {who}&apos;re reading
              </h2>
              {studies.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setOpen("reading")} aria-haspopup="dialog" aria-label={`Change what ${who}'re reading`}>
                  {study ? "Change" : "Choose"}
                </Button>
              )}
            </div>
            {study ? (
              <div className="panel p-3">
                <Link href={studyHref(study)} className="-m-1 block rounded-xl p-1 hover:bg-secondary">
                  <LessonLine study={study} label={own ? "Chosen for this Lifeline" : "This week's lesson"} note={readOn(study.id)} end={<Chevron />} />
                </Link>
                {/* Tonight they may be at a house without signal. */}
                <KeepForLater path={studyHref(study)} />
                <KeepForLater path={leadHref(study)} />
                <Button asChild variant="outline" size="sm" className="mt-3 w-full">
                  <Link href={leadHref(study)}>Lead this lesson</Link>
                </Button>
              </div>
            ) : (
              <p className="rounded-xl border-2 border-dashed border-border px-4 py-3.5 text-[0.9375rem] text-muted-foreground">
                {studies.length > 0 ? (
                  "There's no lesson for this week yet. You can choose one for this Lifeline."
                ) : (
                  <>
                    Our library is still empty.{" "}
                    <Link href="/admin/studies" className="link">
                      Add a lesson
                    </Link>{" "}
                    and it shows up here.
                  </>
                )}
              </p>
            )}
          </section>
        )}

        {active && !nobodyYet && (
          <section aria-labelledby="group-chat">
            <h2 id="group-chat" className="sr-only">
              For the group chat
            </h2>
            <CopyText
              title="For the group chat"
              note="Read it first, then paste it."
              text={lifelineInvite(lifeline, { day: next, today, reading: study && { passage: study.passage, link: origin + studyHref(study) } })}
            />
          </section>
        )}
      </div>

      <div className="min-w-0 space-y-8">
        <section aria-labelledby="who">
          <div className="mb-2.5 flex items-center justify-between gap-3">
            <h2 id="who" tabIndex={-1} className="title-lg outline-none">
              Who&apos;s in it <span className="tabular-nums text-muted-foreground">{people.length}</span>
            </h2>
            {active && !nobodyYet && (
              <Button variant="outline" size="sm" onClick={() => setOpen("add")} aria-haspopup="dialog">
                Add people
              </Button>
            )}
          </div>
          {people.length > 0 ? (
            <ul className="panel divide-y-2 divide-muted overflow-hidden">
              {people.map(({ person: one, role }) => (
                <li key={one.memberId}>
                  <button type="button" onClick={() => setPerson(one)} aria-haspopup="dialog" className="block w-full px-3.5 py-2.5 -outline-offset-4 hover:bg-secondary">
                    <PersonLine person={one} tags={leads(role) && <Tag tone="cream">{ROLES[role]}</Tag>} detail={lastThere(one, lifeline, today)} end={<Chevron />} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Nobody in it yet">Add whoever leads it first, then the people who come.</Empty>
          )}
        </section>

        {!(nobodyYet && met.length === 0) && (
          <PastMeetings
            lifeline={lifeline}
            meetings={meetings}
            data={data}
            onChange={(earlier) => {
              // For when it turns out not to have happened, and its row goes.
              focusAfter("past")
              weMet.open({ earlier })
            }}
          />
        )}

        {active && (
          <Button variant="link" size="sm" className="px-1 text-muted-foreground" onClick={() => void close()}>
            Close this Lifeline
          </Button>
        )}
      </div>

      {open === "change" && (
        <ChangeLifeline lifeline={lifeline} onClose={() => setOpen(null)} onSave={(values) => void save(lifeline, values, `${values.name ?? name} was changed`)} />
      )}
      {open === "add" && (
        // Tapping someone twice, to be sure, mustn't take them out again.
        <SteadyTaps>
          <AddPeople lifeline={lifeline} data={data} save={save} change={disciples.change} onClose={() => setOpen(null)} />
        </SteadyTaps>
      )}
      {open === "reading" && (
        <Sheet open onClose={() => setOpen(null)} title={`What will ${who} read?`}>
          <div className="space-y-5">
            {own && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => {
                  setOpen(null)
                  void save(lifeline, { studyId: null }, `${subject}'re reading this week's lesson again`)
                }}
              >
                This week&apos;s lesson, like everyone
              </Button>
            )}
            <PickLesson
              studies={studies}
              current={study?.id ?? null}
              note={(one) => readOn(one.id)}
              onPick={(one) => {
                setOpen(null)
                if (one.id !== study?.id) void save(lifeline, { studyId: one.id }, `${subject}'re reading ${one.title}`)
              }}
            />
          </div>
        </Sheet>
      )}
      {person && (
        <PersonInLifeline
          person={person}
          lifeline={lifeline}
          lastThere={lastThere(person, lifeline, today)}
          onClose={() => setPerson(null)}
          save={(...change) => {
            focusAfter("who")
            return save(...change)
          }}
        />
      )}
      {weMet.sheet}
      {confirmDialog}
    </div>
  )
}

const RANK = { leader: 0, co_leader: 1, member: 2 }

/** Whoever leads first, then by name. */
function whoIsInIt(lifeline: Lifeline, data: DisciplesResponse) {
  return lifeline.people
    .flatMap(({ memberId, role }) => {
      const person = personIn(data, memberId)
      return person ? [{ person, role }] : []
    })
    .sort((a, b) => RANK[a.role] - RANK[b.role] || byName(a.person, b.person))
}

/** 'Last there Dec 19'. Only the latest meetings are known here, so it doesn't say more than that. */
function lastThere({ memberId }: DisciplePerson, { met, earlier }: LifelineWithMeetings, today: string): string {
  const last = met.find((one) => one.people.includes(memberId))
  if (last) return `Last there ${onDay(last.day, today)}`
  return earlier ? "No record lately" : "No record yet"
}

function PageLoading() {
  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div aria-hidden="true" className="overflow-hidden rounded-2xl border-2 border-disabled bg-card">
        <Skeleton className="h-[7.5rem] rounded-none sm:h-36" />
        <div className="space-y-3 px-4 pb-5 pt-5">
          <Skeleton className="h-8 w-4/5" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-14 rounded-full" />
        </div>
      </div>
      <Loading label="Loading this Lifeline" rows={4} />
    </div>
  )
}
