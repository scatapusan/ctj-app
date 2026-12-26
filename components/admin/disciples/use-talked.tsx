"use client"

import { useState } from "react"
import { useConsole } from "@/components/admin/console"
import { withLastTimes, withTalk } from "@/components/admin/disciples/changes"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { onDay } from "@/components/admin/disciples/words"
import { callName } from "@/components/admin/person-line"
import { TalkedWhenSheet } from "@/components/public/me/talked-when"
import { messageOf } from "@/lib/api-client"
import type { DisciplePerson, HowTalked } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { toast } from "@/lib/toast"

type Whom = Pick<DisciplePerson, "memberId" | "firstName" | "nickname" | "minor">

/** What a page does with it: show it ahead of the server, and take it off again. */
interface OnThePage {
  show: (talk: { id: string; how: HowTalked; day: string }) => void
  hide: (id: string) => void
}

const SAID: Record<HowTalked, string> = { talked: "You talked with", called: "You called", messaged: "You messaged" }
/** For anyone under 18 it was their parent who got the message, or the call. */
const whom = (person: Whom, how: HowTalked) => (person.minor && how !== "talked" ? `${callName(person)}'s parent` : callName(person))

/**
 * One tap to remember that they've talked with someone, today unless they say
 * otherwise. It shows at once, and can be taken back or put on another day.
 */
export function useNoteTalk() {
  const { call } = useConsole()
  const [choosing, setChoosing] = useState<{ person: Whom; today: string; page: OnThePage } | null>(null)

  async function note(person: Whom, page: OnThePage, how: HowTalked = "talked", day = manilaDay()): Promise<void> {
    const id = newId()
    const today = manilaDay()
    async function undo() {
      page.hide(id)
      try {
        await call("/api/admin/talks", { method: "DELETE", body: { id } })
      } catch (failure) {
        page.show({ id, how, day })
        toast.error("Couldn't undo that", { description: messageOf(failure), action: { label: "Try again", onClick: () => void undo() } })
      }
    }

    page.show({ id, how, day })
    try {
      await call("/api/admin/talks", { method: "POST", body: { id, personId: person.memberId, day, how } })
    } catch (failure) {
      page.hide(id)
      toast.error(`Not saved for ${callName(person)}`, { description: messageOf(failure) })
      return
    }
    const notToday = {
      label: "Not today",
      onClick: () => {
        void undo()
        setChoosing({ person, today, page })
      },
    }
    toast.success(`${SAID[how]} ${whom(person, how)} ${onDay(day, today)}`, {
      action: { label: "Undo", onClick: () => void undo() },
      other: how === "talked" && day === today ? notToday : undefined,
    })
  }

  const sheet = choosing && (
    <TalkedWhenSheet
      name={callName(choosing.person)}
      today={choosing.today}
      onClose={() => setChoosing(null)}
      onDay={(day) => {
        setChoosing(null)
        void note(choosing.person, choosing.page, "talked", day)
      }}
    />
  )
  return { note, sheet }
}

export type SayTalked = (person: DisciplePerson, how?: HowTalked, day?: string) => Promise<void>

/** The same, for the pages where everyone is. */
export function useTalked({ change }: Pick<Disciples, "change">, also?: Partial<OnThePage>): { say: SayTalked; sheet: React.ReactNode } {
  const { memberId: me } = useConsole()
  const { note, sheet } = useNoteTalk()
  const say: SayTalked = (person, how, day) =>
    note(
      person,
      {
        show: (talk) => {
          change(withTalk(person.memberId, { day: talk.day, how: talk.how, by: me }))
          also?.show?.(talk)
        },
        hide: (id) => {
          change(withLastTimes(person))
          also?.hide?.(id)
        },
      },
      how,
      day,
    )
  return { say, sheet }
}
