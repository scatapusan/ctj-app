"use client"

import { useState } from "react"
import Link from "next/link"
import { ChangeSheet, WhatYouCanDo } from "@/components/admin/prayers/actions"
import { FromLeadersSheet, type Writing } from "@/components/admin/prayers/from-leaders-sheet"
import type { Part, Prayers } from "@/components/admin/prayers/use-prayers"
import { isAnswered } from "@/components/public/pray/glad"
import { AnsweredPlate, colorsOf, sizeOf } from "@/components/public/pray/prayer-card"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Empty } from "@/components/ui/empty"
import { Tag } from "@/components/ui/tag"
import { howFar } from "@/lib/manila"
import type { LeaderPrayer } from "@/lib/prayer-types"
import { cn } from "@/lib/utils"

/** The serious ones first, then the newest day. */
const inOrder = (a: LeaderPrayer, b: LeaderPrayer) =>
  Number(b.reason === "help") - Number(a.reason === "help") || b.day.localeCompare(a.day) || a.id.localeCompare(b.id)

/** What we keep among ourselves, to pray for. */
export function WithTheLeaders({ all, today, prayers }: { all: LeaderPrayer[]; today: string; prayers: Prayers }) {
  const ours = all.filter((prayer) => prayer.place === "leaders").sort(inOrder)
  return (
    <>
      <p className="mb-4 max-w-2xl text-muted-foreground">Only core leaders and admins see these. Please pray for them, and don&apos;t pass them on.</p>
      {ours.length > 0 && (
        <Button className="mb-5" asChild>
          <Link href="/admin/pray">Pray through them</Link>
        </Button>
      )}
      <List list={ours} today={today} prayers={prayers} empty={<Empty title="Nothing here">Prayers that are only for the leaders are kept here once one of us has read them.</Empty>} />
    </>
  )
}

/** What everyone sees. */
export function OnTheWall({ all, today, prayers }: { all: LeaderPrayer[]; today: string; prayers: Prayers }) {
  const wall = all.filter((prayer) => prayer.place === "wall").sort(inOrder)
  const [writing, setWriting] = useState<Writing | null>(null)
  return (
    <>
      <div className="mb-5 flex flex-wrap gap-2.5">
        <Button onClick={() => setWriting({ kind: "new" })}>Write one from the leaders</Button>
        {wall.length > 0 && (
          <Button variant="outline" asChild>
            <Link href="/pray?through=1">Pray through them</Link>
          </Button>
        )}
      </div>
      <List
        list={wall}
        today={today}
        prayers={prayers}
        onUpdate={(prayer, answered) => setWriting({ kind: "update", prayerId: prayer.id, answered })}
        empty={<Empty title="The wall is empty">Write the first one from the leaders. It helps people see how it works.</Empty>}
      />
      {writing && (
        <FromLeadersSheet
          writing={writing}
          onClose={() => setWriting(null)}
          onSaved={() => {
            setWriting(null)
            void prayers.reload()
          }}
        />
      )}
    </>
  )
}

function List({
  list,
  today,
  prayers,
  onUpdate,
  empty,
}: {
  list: LeaderPrayer[]
  today: string
  prayers: Prayers
  /** An update to one that leaders wrote. */
  onUpdate?: (prayer: LeaderPrayer, answered: boolean) => void
  empty: React.ReactNode
}) {
  const [changing, setChanging] = useState<{ prayer: LeaderPrayer; part: Part } | null>(null)
  if (list.length === 0) return empty
  return (
    <>
      <ul className="space-y-3 lg:columns-2 lg:gap-4">
        {list.map((prayer) => (
          <li key={prayer.id} className="break-inside-avoid">
            <Placed prayer={prayer} today={today} onChange={(part) => setChanging({ prayer, part })} onUpdate={onUpdate} />
          </li>
        ))}
      </ul>
      {changing && <ChangeSheet {...changing} prayers={prayers} onClose={() => setChanging(null)} />}
    </>
  )
}

function Placed({
  prayer,
  today,
  onChange,
  onUpdate,
}: {
  prayer: LeaderPrayer
  today: string
  onChange: (part: Part) => void
  onUpdate?: (prayer: LeaderPrayer, answered: boolean) => void
}) {
  const { kind, words, day, place, reason, audience, fromLeaders, readBy, updates } = prayer
  const isSerious = reason === "help"
  const quiet = fromLeaders ? "text-on-ink" : "text-muted-foreground"
  const button = fromLeaders ? "ink" : "outline"
  return (
    <article className={cn("rounded-2xl border-2 border-foreground px-4 pb-3 pt-3.5", colorsOf(prayer))}>
      <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[0.9375rem] font-semibold", quiet)}>
        {isSerious && <Tag tone="new">Serious</Tag>}
        {fromLeaders ? (
          <span className="font-bold text-primary">From the leaders</span>
        ) : (
          kind === "thanks" && <span className="font-bold text-accent">Thanking God</span>
        )}
        {place === "leaders" && audience === "leaders" && <Tag>They chose only us</Tag>}
        {place === "leaders" && reason === "names" && <Tag>It names someone</Tag>}
        <span>
          {howFar(day, today)}
          {readBy && !fromLeaders && `, read by ${readBy}`}
        </span>
      </p>
      <p className={cn("mt-2 whitespace-pre-line break-words", sizeOf(words))}>{words}</p>
      {updates
        .filter((update) => update.place !== "waiting")
        .map((update) => (
          <div key={update.id} className={cn("mt-3.5 border-l-4 pl-3", fromLeaders ? "border-ink-line" : "border-border")}>
            {update.answered && <AnsweredPlate className="mb-1.5 inline-block text-base" />}
            <p className="whitespace-pre-line break-words font-semibold">{update.words}</p>
            <p className={cn("flex flex-wrap items-center gap-x-3 text-[0.9375rem]", quiet)}>
              {howFar(update.day, today)}
              {place === "wall" && update.place === "leaders" && <span className="font-bold">Only we see this one</span>}
              <button type="button" onClick={() => onChange(update)} className={cn("link min-h-11", quiet, fromLeaders && "hover:text-background")}>
                Change
              </button>
            </p>
          </div>
        ))}
      {isSerious && (
        <Disclosure title="What you can do" className="mt-3 border-t-2 border-muted pt-1">
          <WhatYouCanDo />
        </Disclosure>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {fromLeaders && onUpdate && (
          <>
            <Button variant={button} size="sm" onClick={() => onUpdate(prayer, false)}>
              Add an update
            </Button>
            {!isAnswered(prayer) && kind === "ask" && (
              <Button variant={button} size="sm" onClick={() => onUpdate(prayer, true)}>
                God answered
              </Button>
            )}
          </>
        )}
        <Button variant={button} size="sm" onClick={() => onChange(prayer)}>
          Change
        </Button>
      </div>
    </article>
  )
}
