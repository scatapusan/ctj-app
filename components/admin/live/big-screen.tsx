"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useDoor } from "@/components/admin/door/use-door"
import { useSendLeftovers } from "@/components/admin/door/waiting-line"
import { lastDoor } from "@/components/admin/door/last-door"
import { likelyEvent, useChosenEvent, useServerMinutes } from "@/components/admin/event-switcher"
import { roomName } from "@/components/admin/games/room"
import { closeTheRest, useKeepsTheRestClosed } from "@/components/admin/live/beside-the-screen"
import { ScanToCheckIn } from "@/components/admin/live/scan-to-check-in"
import { callName } from "@/components/admin/person-line"
import { EventPrint } from "@/components/brand/event-print"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError } from "@/components/ui/load-error"
import { ApiFailure } from "@/lib/api-client"
import { isOver } from "@/lib/check-in-window"
import type { ConsoleEvent } from "@/lib/api-types"
import { anotherIsOn, isOnNow, isOverNow, whenIsIt } from "@/lib/console-events"
import { clockTime, manilaDay } from "@/lib/manila"
import { useWakeLock } from "@/lib/use-wake-lock"
import { cn } from "@/lib/utils"

const REFRESH_MS = 6_000
const BEFORE_THEM = 3

/** The one whose door is open in this browser, when there are two today. It may have no time, or be set up hours early. */
function likeTheDoor(events: ConsoleEvent[], now?: Date): ConsoleEvent | null {
  const atTheDoor = events.find((event) => event.id === lastDoor())
  return atTheDoor && !isOverNow(atTheDoor, now) && (atTheDoor.phase === "today" || isOnNow(atTheDoor, now)) ? atTheDoor : likelyEvent(events, now)
}

export function BigScreen({ origin }: { /** Where the code on it leads. */ origin: string }) {
  const { data, events, event, choose, error, loading, reload } = useChosenEvent({ guess: likeTheDoor })
  const now = useServerMinutes(data?.now)
  const another = event && now && anotherIsOn(event, events, now, { anyThatIsOn: true })
  // Nobody stands beside it, and people scan what's on it. In the evening that mustn't be the morning's event anymore.
  const goTo = another && isOnNow(another, now) && isOverNow(event, now) ? another.id : null
  useEffect(() => {
    if (goTo) choose(goTo)
  }, [goTo, choose])
  useWakeLock()
  useSendLeftovers()
  useKeepsTheRestClosed()

  if (event) return <Room key={event.id} chosen={event} today={now ? manilaDay(now) : undefined} another={another && { id: another.id, says: `${another.name} is ${whenIsIt(another, now)}.` }} onChoose={choose} origin={origin} />
  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <h1 className="title-xl mb-5">Big screen</h1>
      {loading ? (
        <p role="status">Loading the event</p>
      ) : error ? (
        <LoadError message={error} onRetry={() => void reload()} />
      ) : (
        <Empty
          title="No events yet"
          action={
            <Button asChild>
              <Link href="/admin/events?new=1">Create an event</Link>
            </Button>
          }
        >
          This shows who has arrived, once there&apos;s an event.
        </Empty>
      )}
    </main>
  )
}

/**
 * What the whole room sees. First names and an initial, only for people who are
 * already in the room, and nothing else about anyone.
 *
 * New faces are welcomed, but not by name. Anyone who scans the code can type
 * whatever they like as theirs, and this would put it on the wall in seconds.
 */
function Room({
  chosen,
  today,
  another,
  onChoose,
  origin,
}: {
  chosen: ConsoleEvent
  /** By the server's clock, once it has said so. */
  today: string | undefined
  another: { id: string; says: string } | null
  onChoose: (id: string) => void
  origin: string
}) {
  const { door, state } = useDoor(chosen.id, { refreshMs: REFRESH_MS })
  const event = state.event ?? chosen
  const { people, marks } = state

  const arrivedAt = (memberId: string) => marks.get(memberId)?.attendedAt ?? ""
  const here = (people ?? [])
    .filter((person) => marks.get(person.memberId)?.state === "attended")
    .sort((a, b) => arrivedAt(b.memberId).localeCompare(arrivedAt(a.memberId)))
  const [latest, ...earlier] = here
  const before = earlier.filter((person) => !person.isNew).slice(0, BEFORE_THEM)
  const count = people ? [...marks.values()].filter((mark) => mark.state === "attended").length : null

  const params = useSearchParams()
  const namesHidden = params.get("names") === "0"
  function toggleNames() {
    const next = new URLSearchParams(window.location.search)
    if (namesHidden) next.delete("names")
    else next.set("names", "0")
    // In the address, so a refresh in the middle of the event can't bring them back.
    window.history.replaceState(null, "", `?${next}`)
  }

  const empty = count === 0
  return (
    <main className="flex min-h-dvh flex-col tv:h-dvh tv:flex-row tv:overflow-hidden">
      <section className="flex min-w-0 flex-1 flex-col gap-6 px-5 pb-6 pt-6 tv:gap-[2.5vh] tv:px-[4vw] tv:pb-[3.5vh] tv:pt-[6vh]">
        <h1 className="line-clamp-2 break-words text-[clamp(1.5rem,min(5.5vh,8vw),4rem)] font-extrabold leading-[1.1] tracking-[-0.02em]">
          {event.name}
        </h1>

        <div className="flex min-h-0 flex-1 flex-col justify-center">
          {count === null ? (
            state.error ? (
              <LoadError message={state.error} onRetry={() => void door.refresh()} className="w-full max-w-lg" />
            ) : (
              <p role="status" className="text-[clamp(1.25rem,4vh,3rem)] font-bold text-muted-foreground">
                Loading
              </p>
            )
          ) : empty ? (
            <p className="text-[clamp(3.5rem,min(17vh,18vw),12rem)] font-black leading-[0.95] tracking-[-0.04em]">Who&apos;s first?</p>
          ) : (
            <>
              <p className="flex flex-wrap items-baseline gap-x-[0.12em] gap-y-4 font-black leading-[0.8] tracking-[-0.05em]">
                <span className={cn("-ml-[0.04em] tabular-nums", count < 100 ? "text-[min(45vh,46vw)]" : "text-[min(40vh,40vw)]")}>{count}</span>
                <span className="text-[clamp(1.75rem,min(7vh,9vw),5rem)] leading-none tracking-[-0.03em]">here</span>
              </p>
              {!namesHidden && latest && (
                <div className="mt-[5.5vh] tv:min-h-[22vh]">
                  <p
                    key={latest.memberId}
                    className="pop-in origin-left break-words text-[clamp(2.25rem,min(9.5vh,11vw),6.5rem)] font-black leading-none tracking-[-0.03em]"
                  >
                    Welcome, <span className="inline-block">{latest.isNew ? "new friend" : callName(latest)}!</span>
                  </p>
                  <p className="mt-[2.5vh] text-[clamp(1.25rem,min(4vh,5vw),2.75rem)] font-bold leading-snug text-muted-foreground tv:line-clamp-1">
                    {before.map(roomName).join(", ")}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        <div className="-ml-2 flex min-h-11 flex-wrap items-center gap-x-2 text-[0.9375rem] font-bold text-muted-foreground">
          <CloseButton />
          {!empty && count !== null && (
            <button type="button" onClick={toggleNames} className="min-h-11 rounded-lg px-2 hover:bg-muted hover:text-foreground">
              {namesHidden ? "Show names" : "Hide names"}
            </button>
          )}
          <FullScreenButton />
          {another && (
            <button type="button" onClick={() => onChoose(another.id)} className="min-h-11 rounded-lg px-2 text-left hover:bg-muted hover:text-foreground">
              {another.says} Show that one.
            </button>
          )}
          {state.error && people && (
            <p role="status" className="px-2">
              No signal. {state.freshAt && `Last updated ${clockTime(state.freshAt)}.`}
            </p>
          )}
        </div>
      </section>

      <section
        className={cn(
          "relative flex shrink-0 items-center justify-center border-edge p-6 max-tv:border-t-2 tv:border-l-4",
          empty ? "tv:w-[52vw]" : "tv:w-[37vw]",
        )}
      >
        <EventPrint seed={event.id} width={700} height={1080} tile={72} pivot={0.8} pivotAt={[0.86, 0.04]} className="absolute inset-0" />
        <ScanToCheckIn event={event} open={event.mode === "checkin" && !isOver(event.day, today)} large={empty} origin={origin} />
      </section>
    </main>
  )
}

/**
 * The app has no Back of its own on an iPhone or a laptop. Whoever taps this may
 * just be passing by, and a leader may have typed their PIN beside it to look
 * something up. So the rest is closed first, and until that has worked, the big
 * screen stays where it is.
 */
function CloseButton() {
  const [state, setState] = useState<"ready" | "closing" | "failed">("ready")
  async function leave() {
    if (state === "closing") return
    setState("closing")
    try {
      await closeTheRest()
    } catch (failure) {
      // Signed out on another tab: then there's only the sign-in page behind it.
      if (!(failure instanceof ApiFailure && failure.status === 403)) return setState("failed")
    }
    window.location.assign("/admin")
  }
  return (
    <>
      <button type="button" onClick={() => void leave()} aria-disabled={state === "closing"} className="min-h-11 rounded-lg px-2 hover:bg-muted hover:text-foreground">
        {state === "closing" ? "Closing" : "Close"}
      </button>
      <span role="status">{state === "failed" && "No signal, so it stays open. Try again."}</span>
    </>
  )
}

/** iPhones can't fill the screen with a web page, so the button isn't offered there. */
function FullScreenButton() {
  const [state, setState] = useState<"unsupported" | "off" | "on">("unsupported")

  useEffect(() => {
    const look = () => setState(!document.fullscreenEnabled ? "unsupported" : document.fullscreenElement ? "on" : "off")
    look()
    document.addEventListener("fullscreenchange", look)
    return () => document.removeEventListener("fullscreenchange", look)
  }, [])

  if (state === "unsupported") return null
  return (
    <button
      type="button"
      onClick={() => void (state === "on" ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}
      className="min-h-11 rounded-lg px-2 hover:bg-muted hover:text-foreground"
    >
      {state === "on" ? "Exit full screen" : "Full screen"}
    </button>
  )
}
