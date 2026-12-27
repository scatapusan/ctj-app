"use client"

import { useRef, useState } from "react"
import { BigScreen } from "@/components/admin/games/big-screen"
import type { RoomPerson } from "@/components/admin/games/room"
import { useSaved } from "@/components/admin/games/use-saved"
import { useOpened } from "@/components/admin/use-opened"
import { EventPrint } from "@/components/brand/event-print"
import { Button } from "@/components/ui/button"
import { SwitchRow } from "@/components/ui/switch"
import type { ConsoleEvent } from "@/lib/api-types"
import { drawInstead, drawNext, NO_DRAW, randomBelow, type Draw } from "@/lib/groups"
import { toast } from "@/lib/toast"

interface SavedDraw extends Draw {
  leaders: boolean
}

/** Long enough that an excited double tap is one draw, not a name nobody got to read. */
const ONE_TAP_MS = 500

const START: SavedDraw = { ...NO_DRAW, leaders: false }

/** One person at random, for sharing, praying or going first. */
export function NameDraw({ event, room }: { event: ConsoleEvent; room: RoomPerson[] }) {
  const [saved, save] = useSaved<SavedDraw>(`ctj-draw-${event.id}`, START)
  const [cameAround, setCameAround] = useState(false)
  const lastTap = useRef(0)
  const big = useOpened("big")

  const byId = new Map(room.map((person) => [person.id, person]))
  const inTheDraw = room.filter((person) => saved.leaders || !person.leader).map((person) => person.id)
  const picked = saved.picked.flatMap((id) => byId.get(id) ?? [])
  const current = byId.get(saved.picked.at(-1) ?? "")
  const left = inTheDraw.filter((id) => !saved.picked.includes(id)).length

  function pick(draw: typeof drawNext) {
    if (performance.now() - lastTap.current < ONE_TAP_MS) return
    lastTap.current = performance.now()
    const next = draw(inTheDraw, saved, randomBelow)
    save({ ...saved, ...next })
    setCameAround(next.picked.length === 1 && saved.picked.length > 1)
    if (big.value !== "draw") big.open("draw")
  }

  function startOver() {
    save({ ...saved, ...NO_DRAW })
    toast.info("Starting over", { action: { label: "Undo", onClick: () => save(saved) } })
  }

  return (
    <div className="gap-6 space-y-5 lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:space-y-0">
      <section aria-label="Draw a name" className="panel p-4">
        <Button size="xl" onClick={() => pick(drawNext)} disabled={inTheDraw.length === 0} className="w-full">
          Pick someone
        </Button>
        <p className="mt-3.5 text-[0.9375rem] tabular-nums text-muted-foreground">
          {inTheDraw.length === 0
            ? "Only leaders are here so far. Turn this on to include them."
            : left === 0
              ? "Everyone has been picked once. The next one starts over."
              : picked.length === 0
                ? `${left} ${left === 1 ? "name" : "names"} in the draw. Nobody comes up twice until everyone has.`
                : `${left} ${left === 1 ? "person hasn't" : "people haven't"} been picked yet.`}
        </p>
        <div className="mt-2 border-t-2 border-muted pt-1">
          <SwitchRow
            label="Include leaders"
            checked={saved.leaders}
            onCheckedChange={(leaders) => save({ ...saved, leaders })}
          />
        </div>
      </section>

      <section aria-labelledby="picked-so-far" className="lg:max-w-md">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <h3 id="picked-so-far" className="title-md">
            Picked so far
          </h3>
          {picked.length > 0 && (
            <Button variant="outline" size="sm" onClick={startOver}>
              Start over
            </Button>
          )}
        </div>
        {picked.length === 0 ? (
          <p className="text-[0.9375rem] text-muted-foreground">Nobody yet.</p>
        ) : (
          <ol className="panel mt-2 divide-y-2 divide-muted px-4">
            {picked.map((person, i) => (
              <li key={person.id} className="flex min-h-12 items-center gap-3 text-[1.0625rem] font-bold">
                <span className="w-6 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>
                {person.name}
              </li>
            ))}
          </ol>
        )}
      </section>

      <BigScreen
        open={big.value === "draw" && current !== undefined}
        onClose={big.close}
        title={event.name}
        footer={
          <div className="mx-auto flex max-w-2xl flex-col gap-3 sm:flex-row-reverse sm:flex-wrap">
            <p aria-live="polite" className="text-center text-[0.9375rem] font-bold empty:hidden sm:w-full">
              {cameAround && "Everyone has been picked once, so this is a new round."}
            </p>
            <Button size="lg" onClick={() => pick(drawNext)} className="sm:flex-1">
              Pick another
            </Button>
            <Button size="lg" variant="outline" onClick={() => pick(drawInstead)} className="px-4 sm:flex-1">
              Not in the room? Pick again
            </Button>
          </div>
        }
      >
        {current && (
          <>
            <p aria-live="polite" className="sr-only">
              {current.name}
            </p>
            <BigName key={saved.picked.length + current.id} seed={event.id} name={current.name} />
          </>
        )}
      </BigScreen>
    </div>
  )
}

/** The name on a plate over the event's print, sized so its longest word just fits. */
function BigName({ seed, name }: { seed: string; name: string }) {
  const longest = Math.max(4, ...name.split(" ").map((word) => word.length))
  return (
    <div aria-hidden="true" className="absolute inset-0 grid place-items-center p-5">
      <EventPrint seed={seed} width={360} height={560} className="absolute inset-0" />
      <p
        className="pop-in relative max-w-full rounded-2xl border-2 border-foreground bg-background px-[5vw] py-[4vh] text-center font-black leading-[0.95] tracking-[-0.04em]"
        style={{ fontSize: `min(${(130 / longest).toFixed(1)}vw, 26vh)` }}
      >
        {name}
      </p>
    </div>
  )
}
