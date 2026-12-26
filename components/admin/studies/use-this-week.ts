"use client"

import { useCallback } from "react"
import { useConsole } from "@/components/admin/console"
import { messageOf } from "@/lib/api-client"
import type { StudyBrief } from "@/lib/api-types"
import { toast } from "@/lib/toast"

/**
 * Choose this week's lesson, with Undo. `show` puts a lesson's id on screen as
 * this week's, before the server knows and again if it says no.
 */
export function useThisWeek(show: (id: string | null) => void) {
  const { call } = useConsole()

  return useCallback(
    async (lesson: Pick<StudyBrief, "id" | "title">, before: string | null) => {
      const set = (id: string, thisWeek: boolean) => call(`/api/admin/studies/${id}`, { method: "PATCH", body: { thisWeek } })
      show(lesson.id)
      try {
        await set(lesson.id, true)
        toast.success(`This week: ${lesson.title}`, {
          action: {
            label: "Undo",
            onClick: async () => {
              show(before)
              try {
                await (before ? set(before, true) : set(lesson.id, false))
              } catch (failure) {
                show(lesson.id)
                toast.error("That didn't change back", { description: messageOf(failure) })
              }
            },
          },
        })
      } catch (failure) {
        show(before)
        toast.error("This week's lesson didn't change", { description: messageOf(failure) })
      }
    },
    [call, show],
  )
}
