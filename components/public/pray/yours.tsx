"use client"

import { useCallback, useEffect, useId, useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { GetHelp } from "@/components/public/pray/get-help"
import { isAnswered } from "@/components/public/pray/glad"
import { forget, remember, standing, useWritten, withoutName, type Written } from "@/components/public/pray/on-this-phone"
import { UpdateSheet } from "@/components/public/pray/update-sheet"
import { howManyPrayed, whereItIs, whereTheUpdateIs } from "@/components/public/pray/where-it-is"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import { messageOf } from "@/lib/api-client"
import { howFar, shortDay } from "@/lib/manila"
import type { MyPrayer, MyPrayersResponse } from "@/lib/prayer-types"
import { toast } from "@/lib/toast"

/** How the ones written here stand now. */
function useMine(written: Written[]) {
  const [prayers, setPrayers] = useState<MyPrayer[] | null>(null)
  /** The wall may have been open since yesterday. */
  const [today, setToday] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const ids = written.map((one) => one.id).join()

  // Also when there's nothing to ask about. Everyone who opens this page asks our
  // server for something, so that its log can't show who had something to send.
  const load = useCallback(async () => {
    setError(null)
    try {
      const keys = written.map(({ id, key }) => ({ id, key }))
      const answer = await withoutName<MyPrayersResponse>("mine", { keys })
      // What a leader wants them to hear comes first.
      setPrayers(answer.prayers.sort((a, b) => Number(b.reason === "help") - Number(a.reason === "help")))
      setToday(answer.today)
      for (const one of written.filter(({ arrived }) => !arrived)) {
        if (answer.prayers.some(({ id }) => id === one.id)) remember({ ...one, arrived: true })
        else forget(one.id)
      }
    } catch (failure) {
      setError(messageOf(failure))
    }
    // The ids say it all: what else is kept about them changes when they're looked at.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids])

  useEffect(() => {
    void load()
    const back = () => document.visibilityState === "visible" && void load()
    document.addEventListener("visibilitychange", back)
    return () => document.removeEventListener("visibilitychange", back)
  }, [load])

  return { prayers, today, error, load, setPrayers }
}

/**
 * What was written on this phone, folded, because somebody may be looking over
 * their shoulder. Folded, it only says whether there's news. It's further down
 * than "Pray through them", so that a phone that goes round isn't handed over
 * with this under everyone's eyes.
 */
export function Yours({ today: whenItLoaded, onGone }: { today: string; /** Taken down, so it's off the wall too. */ onGone: (id: string) => void }) {
  const written = useWritten()
  const { prayers, today: now, error, load, setPrayers } = useMine(written)
  const today = now ?? whenItLoaded
  const [open, setOpen] = useState(false)
  /** What was new when they opened it. */
  const [fresh, setFresh] = useState<string[]>([])
  const [adding, setAdding] = useState<{ prayer: Written; answered: boolean; forLeaders: boolean } | null>(null)
  const { confirm, confirmDialog } = useConfirm()
  const id = useId()

  const seenBefore = (prayer: MyPrayer) => written.find((one) => one.id === prayer.id)?.seen === standing(prayer)
  const news = prayers?.filter((prayer) => !seenBefore(prayer)).map((prayer) => prayer.id) ?? []
  const newsNow = news.join()

  // Looking at them is what makes them old news.
  useEffect(() => {
    if (!open || !newsNow || !prayers) return
    setFresh((before) => [...new Set([...before, ...newsNow.split(",")])])
    for (const prayer of prayers) {
      const one = written.find(({ id }) => id === prayer.id)
      if (one) remember({ ...one, seen: standing(prayer) })
    }
  }, [open, newsNow, prayers, written])

  const known = written.filter((one) => one.arrived)
  if (known.length === 0) return null

  async function takeDown(prayer: MyPrayer) {
    const yes = await confirm({
      title: "Take it down?",
      body: "It goes away for good, for everyone, and its updates with it.",
      confirmLabel: "Take it down",
      cancelLabel: "Leave it",
      tone: "destructive",
    })
    const own = written.find((one) => one.id === prayer.id)
    if (!yes || !own) return
    const before = prayers
    setPrayers((now) => now && now.filter((one) => one.id !== prayer.id))
    try {
      await withoutName("take down", { id: own.id, key: own.key })
      forget(own.id)
      onGone(own.id)
      toast.success("It's gone.")
    } catch (failure) {
      setPrayers(before)
      toast.error("It's still there", { description: messageOf(failure) })
    }
  }

  async function forgetAll() {
    const yes = await confirm({
      title: "Forget them on this phone?",
      body: "Nobody will find them here anymore, and they stay where they are. But you can't add an update or take one down after this.",
      confirmLabel: "Forget them",
      cancelLabel: "Keep them",
      tone: "default",
    })
    if (yes) forget(...written.map((one) => one.id))
  }

  return (
    <section aria-labelledby={id} className="rounded-2xl border-2 border-foreground bg-card">
      <h2>
        <button
          id={id}
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 text-left"
        >
          <span className="min-w-0">
            <span className="title-md">Yours</span>
            <span className="ml-2 text-[0.9375rem] font-semibold text-muted-foreground">Written on this phone</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {news.length > 0 && !open && <Tag tone="new">News</Tag>}
            <svg viewBox="0 0 16 16" aria-hidden="true" className={open ? "size-4 rotate-180" : "size-4"}>
              <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        </button>
      </h2>

      {open && (
        <div className="px-4 pb-3">
          {!prayers && (error ? <LoadError message={error} onRetry={load} className="mb-3" /> : <Skeleton className="mb-3 h-24" />)}
          {prayers && (
            <ul className="divide-y-2 divide-foreground border-y-2 border-foreground">
              {prayers.map((prayer) => (
                <li key={prayer.id} className="py-4">
                  <Mine
                    prayer={prayer}
                    today={today}
                    fresh={fresh.includes(prayer.id)}
                    onUpdate={(answered) =>
                      setAdding({ prayer: written.find((one) => one.id === prayer.id)!, answered, forLeaders: prayer.audience === "leaders" })
                    }
                    onTakeDown={() => takeDown(prayer)}
                  />
                </li>
              ))}
              {known
                .filter((one) => !prayers.some((prayer) => prayer.id === one.id))
                .map((one) => (
                  <li key={one.id} className="flex items-center justify-between gap-3 py-3">
                    <p className="text-[0.9375rem]">
                      What was written on {shortDay(one.day, today)} isn&apos;t here anymore. Prayers go away after 30 days, and leaders can delete one.
                    </p>
                    <Button variant="outline" size="sm" onClick={() => forget(one.id)}>
                      Okay
                    </Button>
                  </li>
                ))}
            </ul>
          )}
          <Button variant="link" className="mt-1 px-0 text-[0.9375rem] text-muted-foreground" onClick={forgetAll}>
            Forget them on this phone
          </Button>
        </div>
      )}

      {adding && (
        <UpdateSheet
          {...adding}
          onClose={() => setAdding(null)}
          onSent={({ quietly } = { quietly: false }) => {
            setAdding(null)
            void load()
            if (quietly) return
            toast.success("Thank you!", {
              description: adding.forLeaders ? "Our leaders will read it. Nobody else will." : "It shows once a leader has read it.",
            })
          }}
        />
      )}
      {confirmDialog}
    </section>
  )
}

function Mine({
  prayer,
  today,
  fresh,
  onUpdate,
  onTakeDown,
}: {
  prayer: MyPrayer
  today: string
  fresh: boolean
  onUpdate: (answered: boolean) => void
  onTakeDown: () => void
}) {
  const { words, day, kind, reason, updates } = prayer
  const prayed = howManyPrayed(prayer)
  return (
    <div className="space-y-3">
      <div>
        <p className="whitespace-pre-line break-words text-[1.1875rem] font-extrabold leading-snug">{words}</p>
        <p className="mt-1 text-[0.9375rem] font-semibold text-muted-foreground">{howFar(day, today)}</p>
      </div>
      {reason === "help" ? (
        <GetHelp words={words}>
          <p className="title-lg">The leaders read this, and they care about you.</p>
          <p>They can&apos;t see who you are, so they can&apos;t come to you.</p>
        </GetHelp>
      ) : (
        <div className="space-y-0.5">
          {fresh && <Tag tone="new">News</Tag>}
          <p>{whereItIs(prayer)}</p>
          {prayed && <p className="font-extrabold">{prayed}</p>}
        </div>
      )}
      {updates.map((update, i) => (
        <div key={i} className="border-l-4 border-border pl-3">
          <p className="whitespace-pre-line break-words font-bold">{update.words}</p>
          <p className="text-[0.9375rem] text-muted-foreground">
            {howFar(update.day, today)}. {whereTheUpdateIs[update.place]}
          </p>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button variant="outline" size="sm" onClick={() => onUpdate(false)}>
          Add an update
        </Button>
        {kind === "ask" && !isAnswered(prayer) && (
          <Button variant="outline" size="sm" onClick={() => onUpdate(true)}>
            God answered
          </Button>
        )}
        <Button variant="link" size="sm" className="min-h-11 px-0 text-muted-foreground" onClick={onTakeDown}>
          Take it down
        </Button>
      </div>
    </div>
  )
}
