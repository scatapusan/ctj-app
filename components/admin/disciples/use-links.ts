"use client"

import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { disciplerOf, linksOf, withLinks } from "@/components/admin/disciples/changes"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { callName } from "@/components/admin/person-line"
import { messageOf } from "@/lib/api-client"
import type { DiscipleLink, DisciplePerson } from "@/lib/api-types"
import { safeMeetings } from "@/lib/discipling-rules"
import { toast } from "@/lib/toast"

const same = (a: DiscipleLink, b: DiscipleLink) => a.disciplerId === b.disciplerId && a.kind === b.kind

/**
 * Who disciples whom, and who hopes to. Every change shows at once, and goes
 * back if it can't be saved. All of them resolve to whether it was saved.
 */
export function useLinks({ data, change }: Pick<Disciples, "data" | "change">) {
  const { call, memberId: me } = useConsole()
  const { confirm, confirmDialog } = useConfirm()

  /** Make who disciples this person, or hopes to, exactly `to`. */
  async function save(person: DisciplePerson, from: DiscipleLink[], to: DiscipleLink[]): Promise<boolean> {
    const { memberId } = person
    const discipler = to.find((link) => link.kind === "disciple")
    // A new discipler takes the place of the one before by themselves, and of their own hope.
    const gone = from.filter(
      (link) => !to.some((one) => same(one, link)) && !(discipler && (link.kind === "disciple" || link.disciplerId === discipler.disciplerId)),
    )
    const added = to.filter((link) => !from.some((one) => same(one, link)))
    change(withLinks(memberId, to))
    try {
      for (const { disciplerId } of gone) await call("/api/admin/disciples", { method: "DELETE", body: { disciplerId, discipleId: memberId } })
      for (const link of added) await call("/api/admin/disciples", { method: "POST", body: link })
      return true
    } catch (failure) {
      change(withLinks(memberId, from))
      toast.error(`Not saved for ${callName(person)}`, { description: messageOf(failure) })
      return false
    }
  }

  async function saveAndSay(
    person: DisciplePerson,
    to: DiscipleLink[],
    said: string,
    { description, onUndone }: { description?: string; onUndone?: () => void } = {},
  ): Promise<boolean> {
    const from = linksOf(data!, person.memberId)
    const saved = await save(person, from, to)
    const undo = async () => {
      if (await save(person, to, from)) onUndone?.()
    }
    if (saved) toast.success(said, { description, action: { label: "Undo", onClick: () => void undo() } })
    return saved
  }

  /** What it says when someone gets a discipler. */
  const nowWith = (discipler: DisciplePerson, disciple: DisciplePerson) =>
    discipler.memberId === me ? `${callName(disciple)} is your disciple now` : `${callName(discipler)} disciples ${callName(disciple)} now`

  return {
    confirmDialog,

    /** Asks first when it would take them away from someone else. `quietly` for a list that says on the spot what it did. */
    async give(
      discipler: DisciplePerson,
      disciple: DisciplePerson,
      { quietly = false, onUndone }: { quietly?: boolean; onUndone?: () => void } = {},
    ): Promise<boolean> {
      const now = disciplerOf(data!, disciple.memberId)
      if (now?.memberId === discipler.memberId) return true
      const name = callName(disciple)
      if (now) {
        const mine = now.memberId === me
        const sure = await confirm({
          title: `Move ${name} to ${discipler.memberId === me ? "you" : callName(discipler)}?`,
          body: mine
            ? `You disciple ${name} now. Tell them first, if you haven't yet. Every time you met stays on file.`
            : `${now.firstName} ${now.lastName} disciples ${name} now. Talk with ${callName(now)} first, if you haven't yet. Every time they met stays on file.`,
          confirmLabel: `Move ${name}`,
          cancelLabel: "Leave it as it is",
          tone: "default",
        })
        if (!sure) return false
      }
      const from = linksOf(data!, disciple.memberId)
      const to: DiscipleLink[] = [
        ...from.filter((link) => link.kind === "prospect" && link.disciplerId !== discipler.memberId),
        { disciplerId: discipler.memberId, discipleId: disciple.memberId, kind: "disciple" },
      ]
      if (quietly) return save(disciple, from, to)
      return saveAndSay(disciple, to, nowWith(discipler, disciple), { description: disciple.minor ? safeMeetings(name) : undefined, onUndone })
    },

    hope(discipler: DisciplePerson, person: DisciplePerson, { quietly = false } = {}): Promise<boolean> {
      const from = linksOf(data!, person.memberId)
      const to: DiscipleLink[] = [...from, { disciplerId: discipler.memberId, discipleId: person.memberId, kind: "prospect" }]
      return quietly ? save(person, from, to) : saveAndSay(person, to, `You hope to disciple ${callName(person)}`)
    },

    /** Not their discipler any more, or no longer hoping to be. */
    end(disciplerId: string, person: DisciplePerson, said: string, { quietly = false } = {}): Promise<boolean> {
      const from = linksOf(data!, person.memberId)
      const to = from.filter((link) => link.disciplerId !== disciplerId)
      return quietly ? save(person, from, to) : saveAndSay(person, to, said)
    },
  }
}
