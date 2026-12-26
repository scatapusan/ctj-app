"use client"

import { useState } from "react"
import { unreadIn, type Prayers } from "@/components/admin/prayers/use-prayers"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Tag } from "@/components/ui/tag"
import { howFar } from "@/lib/manila"
import type { LeaderPrayer } from "@/lib/prayer-types"

/** For the night that one bored kid sends forty. Nothing that may be serious is ticked for anyone. */
export function ClearMany({ waiting, today, prayers, onDone }: { waiting: LeaderPrayer[]; today: string; prayers: Prayers; onDone: () => void }) {
  const [chosen, setChosen] = useState<string[]>([])
  const harmless = waiting.filter((prayer) => !prayer.serious).map((prayer) => prayer.id)
  const all = harmless.every((id) => chosen.includes(id))
  const going = waiting.filter((prayer) => chosen.includes(prayer.id))

  function clear() {
    const isWhole = (prayer: LeaderPrayer) => prayer.place === "waiting"
    prayers.remove(
      {
        prayers: going.filter(isWhole).map((prayer) => prayer.id),
        updates: going.filter((prayer) => !isWhole(prayer)).flatMap((prayer) => unreadIn(prayer).map((part) => part.id)),
        was: "waiting",
      },
      going.length === 1 ? "Deleted" : `Deleted ${going.length}`,
    )
    onDone()
  }

  return (
    <div className="max-w-2xl">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">Tick what should go.</p>
        <Button variant="outline" size="sm" onClick={() => setChosen(all ? [] : harmless)}>
          {all ? "Tick none" : "Tick all"}
        </Button>
      </div>
      <ul className="mt-3 divide-y-2 divide-disabled border-y-2 border-disabled">
        {waiting.map((prayer) => (
          <li key={prayer.id}>
            <label className="flex min-h-14 cursor-pointer items-start gap-3 py-3">
              <Checkbox
                checked={chosen.includes(prayer.id)}
                onCheckedChange={(on) => setChosen(on === true ? [...chosen, prayer.id] : chosen.filter((id) => id !== prayer.id))}
              />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-3 break-words font-semibold">{unreadIn(prayer).map((part) => part.words).join(" / ")}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {prayer.serious && <Tag tone="new">May be serious</Tag>}
                  {howFar(unreadIn(prayer)[0].day, today)}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {/* Above the tab bar, so forty of them don't have to be scrolled past. */}
      <div className="scrolls-when-short sticky bottom-[calc(3.875rem+env(safe-area-inset-bottom,0px))] -mx-4 grid grid-cols-2 gap-2.5 border-t-2 border-foreground bg-background px-4 pb-4 pt-3 lg:bottom-0 lg:mx-0 lg:px-0">
        <Button variant="outline" size="lg" onClick={onDone}>
          Back
        </Button>
        <Button variant="destructive" size="lg" disabled={going.length === 0} onClick={clear}>
          {going.length === 0 ? "Delete" : `Delete ${going.length}`}
        </Button>
      </div>
    </div>
  )
}
