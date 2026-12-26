"use client"

import { useRef } from "react"
import { useConsole } from "@/components/admin/console"
import { changed, withLifeline, type LifelineChange } from "@/components/admin/disciples/changes"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { messageOf } from "@/lib/api-client"
import type { Lifeline } from "@/lib/api-types"
import { toast } from "@/lib/toast"

/** What takes a change back. */
function opposite(lifeline: Lifeline, { join = [], leave = [], ...values }: LifelineChange): LifelineChange {
  const touched = new Set([...join.map((person) => person.memberId), ...leave])
  const were = lifeline.people.filter((person) => touched.has(person.memberId))
  return {
    ...Object.fromEntries(Object.keys(values).map((key) => [key, lifeline[key as keyof typeof values]])),
    join: were,
    leave: join.map((person) => person.memberId).filter((id) => !were.some((person) => person.memberId === id)),
  }
}

/**
 * Change a Lifeline, or who's in it. It shows at once, and goes back if it can't
 * be saved. One after the other, so on slow signal the last tap is also the last
 * one saved.
 */
export function useLifelines({ change }: Pick<Disciples, "change">) {
  const { call } = useConsole()
  const line = useRef<Promise<unknown>>(Promise.resolve())

  /** Resolves to whether it was saved. `said` is for changes that take a message with Undo. */
  function save(lifeline: Lifeline, patch: LifelineChange, said?: string, onUndone?: () => void): Promise<boolean> {
    change(withLifeline(lifeline.id, patch))
    const back = opposite(lifeline, patch)
    const sent = line.current.then(async () => {
      try {
        await call(`/api/admin/lifelines/${lifeline.id}`, { method: "PATCH", body: patch })
      } catch (failure) {
        change(withLifeline(lifeline.id, back))
        toast.error(`${lifeline.name} wasn't changed`, { description: messageOf(failure) })
        return false
      }
      const undo = async () => {
        if (await save(changed(lifeline, patch), back)) onUndone?.()
      }
      if (said) toast.success(said, { action: { label: "Undo", onClick: () => void undo() } })
      return true
    })
    line.current = sent
    return sent
  }
  return save
}
