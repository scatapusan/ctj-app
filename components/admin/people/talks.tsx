"use client"

import { useState } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { howTheyTalked } from "@/components/admin/disciples/last-times"
import { onDay } from "@/components/admin/disciples/words"
import { Button } from "@/components/ui/button"
import { messageOf } from "@/lib/api-client"
import type { TalkedWith } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { toast } from "@/lib/toast"

const AT_FIRST = 6

/** Every talk on record, behind a button. One that was noted by mistake can go. */
export function Talks({
  talks,
  onChange,
}: {
  talks: TalkedWith[]
  /** The list is this now. `saved` once the server knows it too. */
  onChange: (talks: TalkedWith[], saved: boolean) => void
}) {
  const { call, memberId: me, isAdmin } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [showing, setShowing] = useState(0)
  const today = manilaDay()
  const inWords = ({ day, how, by }: TalkedWith) => [onDay(day, today), howTheyTalked(how, by && (by.memberId === me ? "you" : by.name))].filter(Boolean).join(", ")

  async function remove(talk: TalkedWith) {
    const sure = await confirm({ title: "Remove this talk?", body: `${inWords(talk)}.`.replace(/^./, (letter) => letter.toUpperCase()), confirmLabel: "Remove" })
    if (!sure) return
    const others = talks.filter((one) => one.id !== talk.id)
    onChange(others, false)
    try {
      await call(talk.followUp ? "/api/admin/follow-ups" : "/api/admin/talks", { method: "DELETE", body: { id: talk.id } })
      onChange(others, true)
      toast.success("Removed")
    } catch (failure) {
      onChange(talks, false)
      toast.error("Couldn't remove it", { description: messageOf(failure) })
    }
  }

  if (talks.length === 0) return null
  return (
    <>
      {showing > 0 && (
        <ul className="mt-2.5 divide-y-2 divide-muted border-t-2 border-muted text-[0.9375rem]">
          {talks.slice(0, showing).map((talk) => (
            <li key={talk.id} className="flex min-h-11 items-center justify-between gap-3">
              <span className="min-w-0 break-words font-bold first-letter:uppercase">{inWords(talk)}</span>
              {((isAdmin && !talk.followUp) || talk.by?.memberId === me) && (
                <Button variant="link" size="sm" className="shrink-0 px-0" onClick={() => void remove(talk)} aria-haspopup="dialog" aria-label={`Remove: ${inWords(talk)}`}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {showing < talks.length && (
        <Button variant="ghost" size="sm" className="-ml-2 mt-1 px-2 underline underline-offset-4" onClick={() => setShowing(showing === 0 ? AT_FIRST : Infinity)}>
          {showing === 0 ? "Show each talk" : `Show all ${talks.length}`}
        </Button>
      )}
      {confirmDialog}
    </>
  )
}
