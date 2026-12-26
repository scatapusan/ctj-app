"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { api, ApiFailure, messageOf } from "@/lib/api-client"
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

const PRAYERS = "/api/admin/prayers"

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
  // Not by itself while they look at it: a prayer that comes up tells a leader in the same room who has just been writing.
  const { data, error, reload, setData } = useLeaderData<LeaderPrayersResponse>(PRAYERS, { refreshMs: Infinity })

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
      await call(PRAYERS, {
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
  /** Send the one that can still be taken back. */
  const send = useRef<(() => void) | null>(null)

  function remove(what: Leaving, said: string) {
    send.current?.()
    const ids = [...what.prayers, ...what.updates]
    const show = () => setHidden((now) => now.filter((id) => !ids.includes(id)))
    setHidden((now) => [...now, ...ids])

    send.current = async () => {
      clearTimeout(timer)
      send.current = null
      // From here on there's nothing to take back.
      toast.dismiss(message)
      try {
        const { left } = await call<{ left: number }>(PRAYERS, { method: "DELETE", body: what, keepalive: true })
        if (left > 0) {
          show()
          toast.info(left === 1 ? "One of them stays" : `${left} of them stay`, { description: "Another leader has read them in the meantime." })
          void reload()
        }
      } catch (failure) {
        // A phone that was put away in the middle of this may have missed the answer. The list knows if it went through.
        const list = await api<LeaderPrayersResponse>(PRAYERS).catch(() => null)
        const isThere = list?.prayers.flatMap(partsOf).some((part) => ids.includes(part.id)) ?? true
        if (list) setData(list)
        show()
        if (isThere) toast.error("Not deleted", { description: messageOf(failure) })
      }
    }
    const timer = setTimeout(send.current, BEFORE_DELETING_MS)
    const message = toast.success(said, {
      duration: BEFORE_DELETING_MS,
      action: {
        label: "Undo",
        onClick: () => {
          clearTimeout(timer)
          send.current = null
          show()
        },
      },
    })
  }
  // Going to another page is a yes. So is putting the phone away: it may close the app without another word.
  useEffect(() => {
    const now = () => send.current?.()
    const putAway = () => document.visibilityState === "hidden" && now()
    // Requests go through the service worker, and it loses most of those from a page that's on its way out. So this
    // begins when leaving begins. iPhones don't say so, and have the second.
    window.addEventListener("beforeunload", now)
    window.addEventListener("pagehide", now)
    document.addEventListener("visibilitychange", putAway)
    return () => {
      window.removeEventListener("beforeunload", now)
      window.removeEventListener("pagehide", now)
      document.removeEventListener("visibilitychange", putAway)
      now()
    }
  }, [])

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
