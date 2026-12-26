"use client"

import { useCallback, useRef } from "react"
import { useConsole } from "@/components/admin/console"
import { callName } from "@/components/admin/person-line"
import type { CarePerson, FollowUpAction } from "@/lib/api-types"
import { ApiFailure, messageOf, type ApiOptions } from "@/lib/api-client"
import { ME } from "@/lib/follow-ups"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

type Latest = CarePerson["latest"]

const NOTHING = () => {}

/**
 * Remember a tap about someone ("I'll say hello", "They replied"). Gives back a
 * way to take it back, as if nobody had tapped anything.
 *
 * It shows straight away. Taps about one person are saved one after the other,
 * so on slow signal the last one tapped is also the last one saved. If the last
 * one fails, the screen goes back to what the server really has.
 */
export function useRecord(show: (memberId: string, latest: Latest) => void) {
  const { call } = useConsole()
  const lines = useRef(new Map<string, { saved: Latest; waiting: number; tail: Promise<void> }>())

  return useCallback(
    (person: CarePerson, action: FollowUpAction): (() => void) => {
      const { memberId, latest } = person
      // Text and then Copy is one message, not two. Another one next week is.
      if (latest?.by === ME && latest.action === action && manilaDay(latest.at) === manilaDay()) return NOTHING

      function send(from: Latest, to: Latest, request: ApiOptions) {
        const line = lines.current.get(memberId) ?? { saved: from, waiting: 0, tail: Promise.resolve() }
        lines.current.set(memberId, line)
        show(memberId, to)

        line.waiting++
        line.tail = line.tail.then(async () => {
          try {
            await call("/api/admin/follow-ups", request)
            line.saved = to
          } catch (error) {
            if (line.waiting === 1) show(memberId, line.saved)
            // 409: the database can't remember taps yet. The follow-up page says so
            // and doesn't offer them; from Home it's only the message that matters.
            if (error instanceof ApiFailure && error.status === 409) return
            toast.error(`Not saved for ${callName(person)}`, { description: messageOf(error) })
          } finally {
            if (--line.waiting === 0) lines.current.delete(memberId)
          }
        })
      }

      const id = newId()
      const tapped: Latest = { action, by: ME, at: new Date().toISOString() }
      send(latest, tapped, { method: "POST", body: { id, memberId, action } })
      return () => send(tapped, latest, { method: "DELETE", body: { id } })
    },
    [call, show],
  )
}
