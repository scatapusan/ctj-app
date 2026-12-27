"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { PinDeclined, useConsole, useLeaderData } from "@/components/admin/console"
import { EventForm } from "@/components/admin/events/event-form"
import { EventStudy } from "@/components/admin/events/event-study"
import { countPhrases, whyLocked } from "@/components/admin/events/planning"
import { SeminarSheet } from "@/components/admin/events/seminar-sheet"
import { ShareKit, shareInvite } from "@/components/admin/events/share-kit"
import type { EventsResponse } from "@/components/admin/event-switcher"
import { RecapView } from "@/components/admin/recap-view"
import { BackLink, PageHeader } from "@/components/admin/shell"
import { useOpened } from "@/components/admin/use-opened"
import { DatePlate } from "@/components/brand/date-plate"
import { EventPrint } from "@/components/brand/event-print"
import { whereAndWhen } from "@/components/public/event-hero"
import { Button } from "@/components/ui/button"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import { messageOf } from "@/lib/api-client"
import type { ConsoleEvent, Recap } from "@/lib/api-types"
import { isOver } from "@/lib/check-in-window"
import { howFar, longDay, weekday } from "@/lib/manila"
import { toast } from "@/lib/toast"

const BACK = { href: "/admin/events", label: "Events" }

/** Two leaders often look after one event, and each has to see what the other changed. */
const REFRESH_MS = 60_000

export function EventPage({ id, origin }: { id: string; origin: string }) {
  const form = useOpened("edit")
  const { data, error, reload } = useLeaderData<EventsResponse>("/api/admin/events", { refreshMs: REFRESH_MS })
  const { isAdmin } = useConsole()
  const [recording, setRecording] = useState(false)
  const [justHidden, setJustHidden] = useState(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const event = data?.events.find((one) => one.id === id)

  if (!data) {
    return error ? (
      <>
        <PageHeader title="Event" back={BACK} />
        <LoadError message={error} onRetry={reload} />
      </>
    ) : (
      <PageLoading />
    )
  }
  if (!event) {
    return (
      <>
        <PageHeader title="This event is gone" back={BACK} />
        <p className="text-muted-foreground">It was deleted, or the link is wrong. The other events are still there.</p>
      </>
    )
  }

  const { today, hasDetails, hasStudy } = data
  const past = event.phase === "past"
  const offShow = isOver(event.day, today)
  const locked = whyLocked(event, isAdmin, today)
  const door = `/admin/checkin?event=${event.id}`
  const openForm = () => form.open("1")

  return (
    <>
      <BackLink {...BACK} />
      {error && (
        <div className="mb-4">
          <StaleNote message={error} onRetry={reload} />
        </div>
      )}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-10">
        <article className="panel overflow-hidden lg:sticky lg:top-8">
          <div className="relative">
            <EventPrint
              seed={event.id}
              width={360}
              height={165}
              pivot={0.85}
              pivotAt={[0.84, 0.2]}
              className="h-40 border-b-2 border-foreground"
            />
            <DatePlate day={event.day} className="absolute bottom-4 left-4" />
          </div>
          <div className="px-4 pb-5 pt-4">
            <p className="flex flex-wrap items-center gap-2 text-[0.9375rem] font-bold text-accent">
              {howFar(event.day, today)}
              {event.mode === "retreat" && <Tag>Retreat</Tag>}
              {!event.visible && !offShow && <Tag tone="core">Hidden</Tag>}
            </p>
            <h1 className="title-xl mt-1 break-words">{event.name}</h1>
            <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">
              <span className="block tabular-nums">
                {weekday(event.day)}, {longDay(event.day)}
              </span>
              {whereAndWhen(event)}
            </p>
            {!past &&
              countPhrases(event).map((phrase) => (
                <p key={phrase} className="mt-2 text-lg font-extrabold tabular-nums">
                  {phrase}
                </p>
              ))}
            {event.phase === "upcoming" && event.mode === "checkin" && event.registered > 0 && (
              <Link href={`/admin/attendance?event=${event.id}`} className="link inline-flex min-h-11 items-center text-[0.9375rem]">
                See who
              </Link>
            )}
            <div className="mt-5 grid gap-3">
              {past ? (
                <Button size="lg" asChild>
                  <Link href={door}>See who came</Link>
                </Button>
              ) : event.phase === "today" ? (
                <Button size="xl" asChild>
                  <Link href={door}>Open the door</Link>
                </Button>
              ) : (
                event.visible && (
                  <Button size="xl" onClick={() => shareInvite(event, origin)}>
                    Share it
                  </Button>
                )
              )}
              {!past && event.visible && (
                <Button variant="outline" asChild>
                  <Link href={`/admin/events/${event.id}/poster`}>Poster and QR</Link>
                </Button>
              )}
              {event.mode === "retreat" && (
                <Button variant="outline" asChild>
                  <Link href={`/admin/attendance?event=${event.id}`}>Retreat records</Link>
                </Button>
              )}
              {!locked && (
                <Button ref={editButton} variant="outline" onClick={openForm}>
                  {!past && hasDetails && !event.startTime && !event.location ? "Add the time and place" : "Edit event"}
                </Button>
              )}
            </div>
            {locked && <p className="mt-4 text-[0.9375rem] text-muted-foreground">{locked}</p>}
          </div>
        </article>

        <div className="min-w-0 space-y-9">
          {event.description && (
            <section aria-labelledby="note" className="rounded-xl bg-secondary px-4 py-3.5">
              <h2 id="note" className="text-[0.9375rem] font-extrabold">
                Note for leaders
              </h2>
              <p className="mt-0.5 whitespace-pre-line break-words">{event.description}</p>
            </section>
          )}
          {!event.visible && !offShow && (
            <HiddenNotice
              event={event}
              canShow={!locked}
              focus={justHidden}
              onShown={() => {
                setJustHidden(false)
                // The button they pressed is about to go. This one is just before what takes its place.
                editButton.current?.focus({ preventScroll: true })
                return reload()
              }}
            />
          )}
          <EventStudy event={event} today={today} onChoose={hasStudy && !past && !locked ? () => form.open("study") : undefined} />
          {past ? (
            // Its messages say when it was, so a corrected date needs new ones.
            <HowItWent key={event.day} event={event} today={today} canCount={hasDetails} />
          ) : (
            event.visible && <ShareKit key={event.id} event={event} origin={origin} />
          )}
          {event.phase !== "upcoming" && event.attended > 0 && (
            <section aria-labelledby="seminar">
              <h2 id="seminar" className="title-lg">
                Was it a seminar?
              </h2>
              <p className="mt-1 text-muted-foreground">
                Record REACH, Fresh Start, Freedom Day or Grand Day for everyone who was there.
              </p>
              <Button variant="outline" className="mt-3" onClick={() => setRecording(true)}>
                Record a seminar
              </Button>
            </section>
          )}
          <HideOrDelete
            event={event}
            offShow={offShow}
            canHide={!locked && !offShow && event.visible}
            onHidden={() => {
              setJustHidden(true)
              return reload()
            }}
          />
        </div>
      </div>

      {form.value && !locked && (
        <EventForm
          key={event.id}
          list={data}
          event={event}
          forStudy={form.value === "study"}
          onClose={form.close}
          onUnsure={reload}
          onSaved={() => {
            form.close()
            toast.success("Changes saved")
            void reload()
          }}
        />
      )}
      {recording && <SeminarSheet event={event} onClose={() => setRecording(false)} />}
    </>
  )
}

/** After the day: who came, how many were in the room, and anyone nobody marked. */
function HowItWent({ event, today, canCount }: { event: ConsoleEvent; today: string; canCount: boolean }) {
  const { data: recap, error, reload } = useLeaderData<Recap>(`/api/admin/events/${event.id}/recap`, { refreshMs: REFRESH_MS })
  const { registered, headcount, doorClosedBy } = event
  return (
    <section aria-labelledby="recap" className="flex flex-col gap-7">
      <h2 id="recap" className="sr-only">
        How it went
      </h2>
      {registered > 0 && (
        <div className="rounded-xl border-2 border-dashed border-foreground px-4 py-3.5">
          <p className="font-extrabold">
            {registered === 1 ? "1 person signed up and was never marked." : `${registered} people signed up and were never marked.`} Did
            they come?
          </p>
          <p className="mt-0.5 text-[0.9375rem]">If they didn&apos;t, there&apos;s nothing to do.</p>
          <Button variant="outline" size="sm" className="mt-3" asChild>
            <Link href={`/admin/checkin?event=${event.id}`}>Mark who came</Link>
          </Button>
        </div>
      )}
      {!recap && error && <LoadError message={error} onRetry={reload} />}
      {!recap && !error && (
        <div role="status" className="space-y-3">
          <span className="sr-only">Loading how it went</span>
          <Skeleton className="h-6 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      )}
      {recap && <RecapView recap={recap} today={today} />}
      {canCount && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t-2 border-muted pt-2">
          <span className="tabular-nums">
            {headcount === null
              ? "Nobody counted the room."
              : `Headcount: ${headcount}${doorClosedBy ? `, by ${doorClosedBy}` : ""}`}
          </span>
          <Link href={`/admin/checkin?event=${event.id}&close=1`} className="link inline-flex min-h-11 items-center">
            {headcount === null ? "Count the room" : "Change"}
          </Link>
        </p>
      )}
    </section>
  )
}

/** Says that nobody else can see it, and is where to bring it back. */
function HiddenNotice({
  event,
  canShow,
  onShown,
  focus,
}: {
  event: ConsoleEvent
  canShow: boolean
  onShown: () => Promise<void>
  /** It was hidden a moment ago, from a button that is now gone. */
  focus: boolean
}) {
  const { call } = useConsole()
  const [busy, setBusy] = useState(false)
  const box = useRef<HTMLElement>(null)
  useEffect(() => {
    if (focus) box.current?.focus()
  }, [focus])

  async function show() {
    setBusy(true)
    try {
      await call(`/api/admin/events/${event.id}`, { method: "PATCH", body: { is_active: true } })
      toast.success("Everyone can see it now")
      await onShown()
    } catch (failure) {
      toast.error("It's still hidden", { description: messageOf(failure) })
    }
    setBusy(false)
  }

  return (
    <section
      ref={box}
      tabIndex={-1}
      aria-labelledby="hidden"
      className="scroll-mt-4 rounded-xl border-2 border-dashed border-foreground px-4 py-3.5 outline-none"
    >
      <h2 id="hidden" className="title-md">
        Only leaders can see this event
      </h2>
      <p className="mt-0.5">Its link won&apos;t open for anyone else, so there&apos;s nothing to share for now.</p>
      {canShow && (
        <Button variant="outline" size="sm" className="mt-3" busy={busy} busyLabel="Showing" onClick={show}>
          Show it to everyone
        </Button>
      )}
    </section>
  )
}

/** At the very end, away from everything used every week. */
function HideOrDelete({
  event,
  offShow,
  canHide,
  onHidden,
}: {
  event: ConsoleEvent
  /** Too long ago for the public pages, hidden or not. */
  offShow: boolean
  canHide: boolean
  onHidden: () => Promise<void>
}) {
  const router = useRouter()
  const { call, isAdmin } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [busy, setBusy] = useState<"hiding" | "deleting" | null>(null)

  async function hide() {
    setBusy("hiding")
    try {
      await call(`/api/admin/events/${event.id}`, { method: "PATCH", body: { is_active: false } })
      await onHidden()
    } catch (failure) {
      toast.error("It's still showing", { description: messageOf(failure) })
    }
    setBusy(null)
  }

  async function remove() {
    const yes = await confirm({
      title: `Delete ${event.name}?`,
      body: <WhatGoes event={event} canHide={canHide} />,
      confirmLabel: "Delete event",
      cancelLabel: "Keep it",
    })
    if (!yes) return
    setBusy("deleting")
    try {
      await call(`/api/admin/events/${event.id}`, { method: "DELETE" })
      toast.success("Event deleted")
      router.replace("/admin/events")
    } catch (failure) {
      if (!(failure instanceof PinDeclined)) toast.error("Couldn't delete it", { description: messageOf(failure) })
      setBusy(null)
    }
  }

  if (!canHide && !isAdmin) return null
  return (
    <section aria-labelledby="remove" className="border-t-2 border-muted pt-5">
      <h2 id="remove" className="title-md">
        {!canHide ? "Added by mistake?" : event.phase === "past" ? "Hide it" : "Not happening?"}
      </h2>
      <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
        {canHide
          ? "Hiding it takes it off the public pages and keeps its list."
          : `The public never sees ${offShow ? "past" : "hidden"} events, so there's rarely a reason to delete one.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2.5">
        {canHide && (
          <Button
            variant="outline"
            size="sm"
            busy={busy === "hiding"}
            busyLabel="Hiding"
            disabled={busy === "deleting"}
            onClick={hide}
          >
            Hide this event
          </Button>
        )}
        {isAdmin && (
          <Button
            variant="link"
            size="sm"
            className="px-0 text-destructive"
            busy={busy === "deleting"}
            busyLabel="Deleting"
            disabled={busy === "hiding"}
            onClick={remove}
          >
            Delete this event
          </Button>
        )}
      </div>
      {confirmDialog}
    </section>
  )
}

function WhatGoes({ event, canHide }: { event: ConsoleEvent; canHide: boolean }) {
  const { attended, registered, mode } = event
  if (attended + registered === 0) return <p>Nobody is on its list. This can&apos;t be undone.</p>
  const lost = [
    attended > 0 && `the record that ${attended === 1 ? "1 person" : `${attended} people`} came`,
    registered > 0 && `${registered === 1 ? "1 sign-up" : `${registered} sign-ups`}`,
    mode === "retreat" && "the guardians' numbers and baby photos they gave for it",
  ].filter(Boolean)
  return (
    <div className="space-y-2.5">
      <p>This erases for good:</p>
      <ul className="list-disc space-y-1 pl-5 font-extrabold text-foreground">
        {lost.map((item) => (
          <li key={String(item)}>{item}</li>
        ))}
      </ul>
      <p>
        People&apos;s own profiles stay. This can&apos;t be undone.
        {canHide && " If it was cancelled, hide it instead and keep the list."}
      </p>
    </div>
  )
}

function PageLoading() {
  return (
    <>
      <BackLink {...BACK} />
      <div role="status" className="grid gap-8 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-10">
        <span className="sr-only">Loading the event</span>
        <div aria-hidden="true" className="overflow-hidden rounded-2xl border-2 border-disabled bg-card">
          <Skeleton className="h-40 rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-8 w-4/5" />
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-5 h-16 rounded-full" />
          </div>
        </div>
        <div aria-hidden="true" className="space-y-4">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      </div>
    </>
  )
}
