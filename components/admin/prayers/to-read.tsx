"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useActions } from "@/components/admin/prayers/actions"
import { ClearMany } from "@/components/admin/prayers/clear-many"
import { unreadIn, type Prayers } from "@/components/admin/prayers/use-prayers"
import { AnsweredPlate, colorsOf, sizeOf } from "@/components/public/pray/prayer-card"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { Tag } from "@/components/ui/tag"
import { howFar } from "@/lib/manila"
import type { LeaderPrayer } from "@/lib/prayer-types"
import { saysHowToReachThem } from "@/lib/prayer-words"
import { useCoversThePage } from "@/lib/open-sheets"
import { cn } from "@/lib/utils"

const READING = "reading"

/** What sounds serious first, then whoever has waited longest. */
const inTurn = (a: LeaderPrayer, b: LeaderPrayer) =>
  Number(b.serious) - Number(a.serious) || unreadIn(a)[0].day.localeCompare(unreadIn(b)[0].day) || a.id.localeCompare(b.id)

/**
 * One at a time, with everything there is to do with it under the thumb. The one
 * that's being read stays where it is, whatever else comes in.
 */
export function ToRead({ prayers, all, today }: { prayers: Prayers; all: LeaderPrayer[]; today: string }) {
  const waiting = all.filter((prayer) => unreadIn(prayer).length > 0).sort(inTurn)
  const [later, setLater] = useState<string[]>([])
  const [clearing, setClearing] = useState(false)
  const [reading, setReading] = useState<string | null>(null)
  // The bottom of the screen is for the buttons. Undo goes to the top.
  useCoversThePage(true)

  const left = waiting.filter((prayer) => !later.includes(prayer.id))
  const now = left.find((prayer) => prayer.id === reading) ?? left[0]
  const nowId = now?.id ?? null
  const before = useRef(nowId)
  useEffect(() => {
    setReading(nowId)
    if (before.current === nowId) return
    before.current = nowId
    // The next one begins at its first word, and the button that had the cursor went with the last one.
    window.scrollTo({ top: 0 })
    if (document.activeElement === document.body) document.getElementById(READING)?.focus({ preventScroll: true })
  }, [nowId])

  if (waiting.length === 0) {
    return (
      <Empty
        title="Everything has been read"
        action={
          <Button asChild>
            <Link href="/pray">See the wall</Link>
          </Button>
        }
      >
        New prayers wait here until one of us has read them. Nobody sees them before that.
      </Empty>
    )
  }
  if (clearing) return <ClearMany waiting={waiting} today={today} prayers={prayers} onDone={() => setClearing(false)} />
  return (
    <div className="max-w-2xl">
      {now ? (
        <Reading key={now.id} prayer={now} today={today} prayers={prayers} onLater={left.length > 1 ? () => setLater([...later, now.id]) : null} />
      ) : (
        <Empty title={later.length === 1 ? "One is left for later" : `${later.length} are left for later`} action={<Button onClick={() => setLater([])}>Read them now</Button>}>
          Another leader can read them too.
        </Empty>
      )}
      {waiting.length > 1 && (
        <Button variant="link" className="mt-1 min-h-11 w-full text-[0.9375rem] text-muted-foreground" onClick={() => setClearing(true)}>
          Delete several at once
        </Button>
      )}
    </div>
  )
}

/** The only way anyone can get to somebody without a name, and they chose to leave it. */
function TheyLeftAWay() {
  return (
    <div className="mt-3 rounded-xl border-2 border-foreground bg-secondary px-4 py-3">
      <h2 className="font-extrabold">They left a way to reach them</h2>
      <p className="mt-0.5 text-[0.9375rem]">
        Reach out today, with another leader beside you. Ask first if they&apos;re safe, and if they can talk now. Talk to your pastor before you tell
        their family.
      </p>
    </div>
  )
}

function Reading({ prayer, today, prayers, onLater }: { prayer: LeaderPrayer; today: string; prayers: Prayers; onLater: (() => void) | null }) {
  const unread = unreadIn(prayer)
  const actions = useActions({ prayer, parts: unread, prayers })
  const isUpdate = prayer.place !== "waiting"
  const wall = actions.canGoOnTheWall
  /** The likeliest first and big. If it may be serious, that isn't the wall. */
  const [first, ...others] = [
    ...(prayer.serious ? [["This sounds serious", actions.soundsSerious] as const] : []),
    ...(wall ? [["Put it on the wall", actions.toTheWall] as const, ["Take out a name", actions.takeOutAName] as const] : []),
    ["Keep it with the leaders", actions.toTheLeaders] as const,
    ...(prayer.serious ? [] : [["This sounds serious", actions.soundsSerious] as const]),
    ["Delete", actions.delete] as const,
  ]

  return (
    <article>
      <div id={READING} tabIndex={-1} className={cn("rounded-2xl border-2 border-foreground px-4 pb-4 pt-3.5 outline-none", colorsOf(prayer))}>
        <p className="flex flex-wrap items-center gap-2">
          {prayer.serious && <Tag tone="new">May be serious</Tag>}
          {prayer.kind === "thanks" && <span className="text-[0.9375rem] font-bold text-accent">Thanking God</span>}
          <Tag tone={prayer.audience === "leaders" ? "core" : "plain"}>{prayer.audience === "leaders" ? "Only for the leaders" : "For everyone"}</Tag>
          <span className="text-[0.9375rem] font-semibold text-muted-foreground">{howFar(unread[0].day, today)}</span>
        </p>
        {isUpdate && (
          <div className="mt-3 border-l-4 border-border pl-3">
            <p className="text-sm font-bold text-muted-foreground">An update to</p>
            <p className="line-clamp-4 whitespace-pre-line break-words text-[0.9375rem]">{prayer.words}</p>
          </div>
        )}
        {unread.map((part, i) => (
          <div key={part.id} className="mt-3">
            {i > 0 && !isUpdate && <p className="mb-1 text-sm font-bold text-muted-foreground">Then they added</p>}
            {part.answered && <AnsweredPlate className="mb-2.5 inline-block" />}
            <p className={`whitespace-pre-line break-words ${sizeOf(part.words)}`}>{part.words}</p>
          </div>
        ))}
      </div>

      {prayer.audience === "leaders" && unread.some((part) => saysHowToReachThem(part.words)) && <TheyLeftAWay />}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <Button size="xl" className="col-span-2" onClick={first[1]}>
          {first[0]}
        </Button>
        {others.map(([label, act]) => (
          <Button key={label} variant="outline" size="lg" className="whitespace-normal px-3 text-base" onClick={act}>
            {label}
          </Button>
        ))}
        {onLater && (
          <Button variant="ghost" className="col-span-2" onClick={onLater}>
            Leave it for later
          </Button>
        )}
      </div>
      {actions.sheets}
    </article>
  )
}
