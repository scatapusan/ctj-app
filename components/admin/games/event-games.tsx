"use client"

import { useEffect, useMemo } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useLeaderData } from "@/components/admin/console"
import { GroupMaker } from "@/components/admin/games/group-maker"
import { NameDraw } from "@/components/admin/games/name-draw"
import { whoIsHere } from "@/components/admin/games/room"
import { replaceInAddress } from "@/components/admin/use-opened"
import { Button } from "@/components/ui/button"
import { FilterChips } from "@/components/ui/choice"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent, DoorMark, DoorResponse } from "@/lib/api-types"

const LATECOMERS_MS = 20_000

/**
 * Everything here happens on the phone once the names are in, so a dead spot in
 * the hall doesn't stop the game. The only thing it asks the server for after
 * that is whether anyone else has come in.
 */
export function EventGames({ event }: { event: ConsoleEvent }) {
  const url = `/api/admin/checkin?eventId=${event.id}`
  const { data, error, reload } = useLeaderData<DoorResponse>(url)
  const marks = useLeaderData<{ marks: DoorMark[] }>(`${url}&light=1`, { refreshMs: LATECOMERS_MS })
  const game = useSearchParams().get("game") === "draw" ? "draw" : "groups"

  const people = data?.people
  const room = useMemo(() => whoIsHere(people ?? []), [people])

  // The quick check has ids but no names, so the full list is only fetched when someone has come or gone.
  const latest = marks.data?.marks
  useEffect(() => {
    if (!latest || !people) return
    const now = latest.filter((mark) => mark.state === "attended").map((mark) => mark.memberId)
    const known = new Set(people.filter((person) => person.state === "attended").map((person) => person.memberId))
    if (now.length !== known.size || now.some((id) => !known.has(id))) void reload()
    // Compared once for each answer. Comparing again when `people` changes would ask in circles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latest, reload])

  const retry = () => {
    void reload()
    void marks.reload()
  }

  if (!data) {
    return error ? (
      <LoadError message={error} onRetry={retry} />
    ) : (
      <div role="status" className="space-y-5">
        <span className="sr-only">Loading who is here</span>
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-64 rounded-2xl lg:max-w-md" />
      </div>
    )
  }

  if (room.length === 0) {
    const ahead = event.phase === "upcoming"
    return (
      <Empty
        title={ahead ? "This one hasn't happened yet" : "Nobody is checked in yet"}
        action={
          ahead ? undefined : (
            <Button variant="outline" asChild>
              <Link href={`/admin/checkin?event=${event.id}`}>Open the door list</Link>
            </Button>
          )
        }
      >
        {ahead ? "Come back when people have arrived." : "Groups and draws use the people on the door list."}
      </Empty>
    )
  }

  const stale = error ?? marks.error
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 lg:justify-start lg:gap-6">
        <h2 className="title-lg tabular-nums">
          {room.length} {room.length === 1 ? "person" : "people"} {event.phase === "past" ? "came" : "here"}
        </h2>
        <FilterChips
          label="What to do"
          value={game}
          onChange={(next) => replaceInAddress("game", next === "groups" ? null : next)}
          options={[
            { value: "groups", label: "Groups" },
            { value: "draw", label: "Draw" },
          ]}
          className="mx-0 px-0"
        />
      </div>
      {stale && <StaleNote message={stale} onRetry={retry} />}
      {game === "groups" ? <GroupMaker event={event} room={room} /> : <NameDraw event={event} room={room} />}
    </div>
  )
}
