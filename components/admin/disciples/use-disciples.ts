"use client"

import { useCallback, useEffect } from "react"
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

/** Everyone, who walks with whom, and the Lifelines: one request behind all of these screens. */
export function useDisciples(): Disciples {
  const { memberId } = useConsole()
  const { data, error, reload, setData } = useLeaderData<DisciplesResponse>("/api/admin/disciples", {
    refreshMs: REFRESH_MS,
    start: last?.leaderId === memberId ? last.data : null,
  })
  useEffect(() => {
    if (data) rememberDisciples(memberId, data)
  }, [data, memberId])
  const change = useCallback((apply: Change) => setData((now) => now && apply(now)), [setData])
  return { data, error, reload, change }
}
