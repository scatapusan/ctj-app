"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { useLeaderData, type Loaded } from "@/components/admin/console"
import { countPhrases } from "@/components/admin/events/planning"
import { DatePlate } from "@/components/brand/date-plate"
import { Disclosure } from "@/components/ui/disclosure"
import { Sheet } from "@/components/ui/sheet"
import { Tag } from "@/components/ui/tag"
import { api } from "@/lib/api-client"
import type { ConsoleEvent } from "@/lib/api-types"
import { todaysEvent } from "@/lib/console-events"
import { relativeDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

export interface EventsResponse {
  today: string
  /** The server's clock. A laptop at church can be hours off, and nobody notices. */
  now: number
  /** Newest first. */
  events: ConsoleEvent[]
  /** Time and place can be saved (the follow-ups migration has run). */
  hasDetails: boolean
  /** What we're studying can be saved (the discipleship and Bible study migration has run). */
  hasStudy: boolean
}

/** Today's event, else the last one that happened, else the next one coming. */
export function likelyEvent(events: ConsoleEvent[], now?: Date): ConsoleEvent | null {
  return (
    todaysEvent(events, now) ??
    events.find((event) => event.phase === "today") ??
    events.find((event) => event.phase === "past") ??
    [...events].reverse().find((event) => event.phase === "upcoming") ??
    null
  )
}

/** Often enough to notice that a new day has begun, or that somebody has just added today's event. */
const REFRESH_MS = 5 * 60_000

const MAY_DIFFER_MS = 60_000

/** What time it is by the server's clock, looked at again every half a minute. Null until it has said so: nothing goes by this laptop's. */
export function useServerMinutes(atServer: number | undefined): Date | null {
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    if (atServer === undefined) return
    let here = true
    let known = { server: atServer, steady: performance.now(), clock: Date.now() }
    async function look() {
      const since = performance.now() - known.steady
      if (Math.abs(Date.now() - known.clock - since) < MAY_DIFFER_MS) return setNow(new Date(known.server + since))
      // Somebody put the clock right in the meantime, or the laptop slept and the other one stood still. Only the server knows.
      const answer = await api<{ now: number }>("/api/now").catch(() => null)
      if (!answer || !here) return
      known = { server: answer.now, steady: performance.now(), clock: Date.now() }
      setNow(new Date(answer.now))
    }
    void look()
    const timer = setInterval(() => void look(), 30_000)
    return () => {
      here = false
      clearInterval(timer)
    }
  }, [atServer])
  return now
}

export interface ChosenEvent extends Loaded<EventsResponse> {
  events: ConsoleEvent[]
  event: ConsoleEvent | null
  choose: (id: string) => void
}

/**
 * The event a screen is about. It lives in the address (?event=), so Back,
 * a refresh and a shared link all land on the same one. `guess` picks when the
 * address doesn't say, and may be limited to some events, such as retreats.
 */
export function useChosenEvent({
  only,
  guess = likelyEvent,
}: { only?: (event: ConsoleEvent) => boolean; guess?: (events: ConsoleEvent[], now?: Date) => ConsoleEvent | null } = {}): ChosenEvent {
  const params = useSearchParams()
  const loaded = useLeaderData<EventsResponse>("/api/admin/events", { refreshMs: REFRESH_MS })
  const wanted = params.get("event")
  const [guessed, setGuessed] = useState<string | null>(null)

  const events = useMemo(
    () => (loaded.data?.events ?? []).filter((event) => !only || only(event)),
    // `only` is a plain rule written inline; it doesn't change what it means between renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loaded.data],
  )
  // A guess is made once. Somebody closing this event's door would change it, and
  // a leader mustn't be moved to another event in the middle of a queue.
  const event = events.find((one) => one.id === wanted) ?? events.find((one) => one.id === guessed) ?? guess(events, loaded.data?.now ? new Date(loaded.data.now) : undefined)
  if (event && event.id !== wanted && event.id !== guessed) setGuessed(event.id)

  const choose = useCallback((id: string) => {
    // Straight to the address bar: no trip to the server just to switch a list.
    const next = new URLSearchParams(window.location.search)
    next.set("event", id)
    window.history.replaceState(null, "", `?${next}`)
  }, [])

  return { ...loaded, events, event, choose }
}

function EventRow({ event, chosen, onChoose }: { event: ConsoleEvent; chosen: boolean; onChoose: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={onChoose}
      className={cn(
        "flex w-full items-center gap-3.5 rounded-xl border-2 p-2.5 text-left",
        chosen ? "border-foreground bg-secondary" : "border-border bg-card hover:border-foreground",
      )}
    >
      <DatePlate day={event.day} size="sm" className="w-14 shrink-0 text-center" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 font-extrabold leading-tight">{event.name}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {event.phase === "today" ? <Tag tone="new">Today</Tag> : relativeDay(event.day)}
          {countPhrases(event).map((phrase) => (
            <span key={phrase} className="tabular-nums">
              {phrase}
            </span>
          ))}
          {!event.visible && <Tag>Hidden</Tag>}
        </span>
      </span>
    </button>
  )
}

/** Pick another event. The same sheet on every screen that is about one. */
export function EventSheet({
  open,
  onClose,
  events,
  chosenId,
  onChoose,
}: {
  open: boolean
  onClose: () => void
  events: ConsoleEvent[]
  chosenId: string | null
  onChoose: (id: string) => void
}) {
  const past = events.filter((event) => event.phase === "past")
  const ahead = events.filter((event) => event.phase !== "past").reverse()
  const row = (event: ConsoleEvent) => (
    <li key={event.id}>
      <EventRow
        event={event}
        chosen={event.id === chosenId}
        onChoose={() => {
          onChoose(event.id)
          onClose()
        }}
      />
    </li>
  )
  return (
    <Sheet open={open} onClose={onClose} title="Which event?">
      {ahead.length > 0 && <ul className="space-y-2">{ahead.map(row)}</ul>}
      {past.length > 0 && (
        <Disclosure title="Past" detail={past.length} defaultOpen={ahead.length < 3} className="mt-3">
          <ul className="space-y-2">{past.map(row)}</ul>
        </Disclosure>
      )}
    </Sheet>
  )
}

/** The current event and a way to change it, for screens on a light page. */
export function EventSwitcher({ events, event, choose }: Pick<ChosenEvent, "events" | "event" | "choose">) {
  const [open, setOpen] = useState(false)
  if (!event) return null
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex w-full items-center gap-3.5 rounded-2xl border-2 border-foreground bg-card p-2.5 pr-4 text-left hover:bg-secondary"
      >
        <DatePlate day={event.day} size="sm" className="w-14 shrink-0 text-center" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-3 font-extrabold leading-tight">{event.name}</span>
          <span className="mt-0.5 block text-sm text-muted-foreground">{relativeDay(event.day)}</span>
        </span>
        <span className="shrink-0 text-[0.9375rem] font-bold underline underline-offset-4">Change</span>
      </button>
      <EventSheet open={open} onClose={() => setOpen(false)} events={events} chosenId={event.id} onChoose={choose} />
    </>
  )
}
