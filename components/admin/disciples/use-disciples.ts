"use client"

import { useEffect, useLayoutEffect } from "react"
import { useConsole, useLeaderData } from "@/components/admin/console"
import type { Change } from "@/components/admin/disciples/changes"
import type { DisciplesResponse } from "@/lib/api-types"

const REFRESH_MS = 5 * 60_000

/**
 * The last answer, with what this leader has tapped since. Going from Disciples
 * to a Lifeline and back shows it at once, while a fresh one loads. In memory
 * only, and only for the leader it was sent to.
 */
let last: { leaderId: string; data: DisciplesResponse } | null = null

export function rememberDisciples(leaderId: string, data: DisciplesResponse) {
  last = { leaderId, data }
}

export interface Disciples {
  data: DisciplesResponse | null
  /** Set when the last try failed. `data` still holds the last good answer. */
  error: string | null
  reload: () => Promise<void>
  /** Show what a tap changes, ahead of the server. */
  change: (apply: Change) => void
}

/**
 * Whatever shows this right now. A message stays up when its page is left, so
 * its Undo has to change the page that's on by then, not the one it came from.
 */
const showing = new Set<Pick<Disciples, "change" | "reload">>()

export function change(apply: Change) {
  if (last) last = { ...last, data: apply(last.data) }
  showing.forEach((page) => page.change(apply))
}
/** Somebody as they're shown now, or null when this leader hasn't opened Disciples yet. */
export const personNow = (memberId: string) => last?.data.people.find((person) => person.memberId === memberId) ?? null
export async function reload() {
  await Promise.all([...showing].map((page) => page.reload()))
}

/** Everyone, who walks with whom, and the Lifelines: one request behind all of these screens. */
export function useDisciples(): Disciples {
  const { memberId } = useConsole()
  const { data, error, reload: load, setData } = useLeaderData<DisciplesResponse>("/api/admin/disciples", {
    refreshMs: REFRESH_MS,
    start: last?.leaderId === memberId ? last.data : null,
  })
  useEffect(() => {
    if (data) rememberDisciples(memberId, data)
  }, [data, memberId])
  // As soon as it's on the screen. A moment later, and an Undo in between would miss it.
  useLayoutEffect(() => {
    const page = { change: (apply: Change) => setData((now) => now && apply(now)), reload: load }
    showing.add(page)
    return () => void showing.delete(page)
  }, [load, setData])
  return { data, error, reload, change }
}
