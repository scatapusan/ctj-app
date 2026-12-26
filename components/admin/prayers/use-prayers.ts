"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { LeaderPrayer, LeaderPrayersResponse, Place, Reason } from "@/lib/prayer-types"
import { toast } from "@/lib/toast"

/** Where a leader puts something they've read. */
export interface Decision {
  /** Which of the words: the prayer itself, its updates, or both. */
  parts: string[]
  place: Place
  /** What the phone that wrote it is told. */
  reason: Reason | null
  /** With a name taken out. */
  words?: Record<string, string>
}

export type Part = Pick<LeaderPrayer, "id" | "words" | "day" | "place"> & { answered?: boolean }
export const partsOf = (prayer: LeaderPrayer): Part[] => [prayer, ...prayer.updates]
/** What nobody has read yet. */
export const unreadIn = (prayer: LeaderPrayer) => partsOf(prayer).filter((part) => part.place === "waiting")

/** The prayer as it is after that. */
function put(prayer: LeaderPrayer, { parts, place, reason, words = {} }: Decision): LeaderPrayer {
  const moved = <T extends Part>(part: T): T => (parts.includes(part.id) ? { ...part, place, words: words[part.id] ?? part.words, readBy: null } : part)
  return { ...moved(prayer), reason, updates: prayer.updates.map(moved) }
}

/** The way back. What's decided together was in one place before. */
function undoing(before: LeaderPrayer, { parts, words }: Decision): Decision {
  const were = partsOf(before).filter((part) => parts.includes(part.id))
  return { parts, place: were[0].place, reason: before.reason, words: words && Object.fromEntries(were.map((part) => [part.id, part.words])) }
}

/** Time enough to take a delete back. Until then, nothing has been deleted. */
const BEFORE_DELETING_MS = 10_000

interface Leaving {
  prayers: string[]
  updates: string[]
  was: Place
}

/**
 * The prayers, for leaders. Everything they do shows at once and can be undone,
 * and goes back by itself when it can't be saved. If another leader was quicker,
 * it shows what they did, and says so.
 */
export function usePrayers() {
  const { call } = useConsole()
  const { data, error, reload, setData } = useLeaderData<LeaderPrayersResponse>("/api/admin/prayers", { refreshMs: 60_000 })

  const change = useCallback(
    (id: string, to: LeaderPrayer | null) =>
      setData((now) => now && { ...now, prayers: now.prayers.flatMap((one) => (one.id !== id ? one : (to ?? []))) }),
    [setData],
  )

  async function save(before: LeaderPrayer, decision: Decision): Promise<LeaderPrayer | null> {
    const { parts, place, reason, words } = decision
    const after = put(before, decision)
    change(before.id, after)
    const were = new Map(partsOf(before).map((part) => [part.id, part.place]))
    try {
      await call("/api/admin/prayers", {
        method: "PATCH",
        body: { id: before.id, saw: before.reason, reason, parts: parts.map((id) => ({ id, was: were.get(id), place, words: words?.[id] })) },
      })
      return after
    } catch (failure) {
      const { code, body } = failure instanceof ApiFailure ? failure : {}
      if (code === "CHANGED") {
        change(before.id, body!.prayer as LeaderPrayer)
        toast.info(messageOf(failure), { description: "So it stays the way they left it. You can still change it." })
      } else if (code === "GONE") {
        change(before.id, null)
        toast.info(messageOf(failure))
      } else {
        change(before.id, before)
        toast.error("Not saved", { description: messageOf(failure) })
      }
      return null
    }
  }

  async function decide(before: LeaderPrayer, decision: Decision, said: string) {
    const after = await save(before, decision)
    if (after) toast.success(said, { action: { label: "Undo", onClick: () => void save(after, undoing(before, decision)) } })
  }

  // ---- Deleting ----------------------------------------------------------------------

  const [hidden, setHidden] = useState<string[]>([])
  const leaving = useRef<{ now: () => void; timer: ReturnType<typeof setTimeout> } | null>(null)

  function remove(what: Leaving, said: string) {
    leaving.current?.now()
    const ids = [...what.prayers, ...what.updates]
    const show = () => setHidden((now) => now.filter((id) => !ids.includes(id)))
    setHidden((now) => [...now, ...ids])

    async function now() {
      clearTimeout(timer)
      leaving.current = null
      try {
        const { left } = await call<{ left: number }>("/api/admin/prayers", { method: "DELETE", body: what })
        if (left > 0) {
          show()
          toast.info(left === 1 ? "One of them stays" : `${left} of them stay`, { description: "Another leader has read them in the meantime." })
        }
        void reload()
      } catch (failure) {
        show()
        toast.error("Not deleted", { description: messageOf(failure) })
      }
    }
    const timer = setTimeout(now, BEFORE_DELETING_MS)
    leaving.current = { now, timer }
    toast.success(said, {
      duration: BEFORE_DELETING_MS,
      action: {
        label: "Undo",
        onClick: () => {
          clearTimeout(timer)
          leaving.current = null
          show()
        },
      },
    })
  }
  // Going to another page is a yes.
  useEffect(() => () => leaving.current?.now(), [])

  const shown = useMemo(
    () =>
      data && {
        ...data,
        prayers: data.prayers
          .filter((prayer) => !hidden.includes(prayer.id))
          .map((prayer) => ({ ...prayer, updates: prayer.updates.filter((update) => !hidden.includes(update.id)) })),
      },
    [data, hidden],
  )
  return { data: shown, error, reload, decide, remove }
}

export type Prayers = ReturnType<typeof usePrayers>
