"use client"

import { useEffect, useMemo, useRef } from "react"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole } from "@/components/admin/console"
import { disciplerOf, linksOf, withLinks, withTyped } from "@/components/admin/disciples/changes"
import { fullNamesOf } from "@/components/admin/disciples/map/web"
import type { Disciples } from "@/components/admin/disciples/use-disciples"
import { theNames } from "@/components/admin/disciples/words"
import { BOXES, type WrittenName } from "@/components/admin/disciples/written-names"
import { callName } from "@/components/admin/person-line"
import { ApiFailure, messageOf } from "@/lib/api-client"
import type { DiscipleLink, DisciplePerson } from "@/lib/api-types"
import { safeMeetings } from "@/lib/discipling-rules"
import { toast } from "@/lib/toast"

/** Takes back what was just done. */
export type Undo = () => Promise<void>

interface Options {
  /** For a list that says on the spot what it did: the way back, as soon as it shows. Null once there's nothing to take back. */
  onShown?: (undo: Undo | null) => void
  /** Called when it has been taken back. */
  onUndone?: () => void
}

type Discipler = Pick<DisciplePerson, "memberId" | "firstName" | "lastName" | "nickname">
type TypedName = Pick<WrittenName, "writer" | "as" | "typed">

/** Whether it was saved. Or who disciples them by now, when another leader was quicker: then nothing was. */
type Outcome = boolean | Discipler

const someoneElse = (failure: unknown) =>
  failure instanceof ApiFailure && failure.code === "SOMEONE_ELSE" ? (failure.body!.discipler as Discipler) : null

const same = (a: DiscipleLink, b: DiscipleLink) => a.disciplerId === b.disciplerId && a.kind === b.kind
const disciplerIn = (links: DiscipleLink[]) => links.find((link) => link.kind === "disciple")?.disciplerId

/** Everything about one person once `disciplerId` disciples them. What the others hope stays. */
const givenTo = (disciplerId: string, discipleId: string, links: DiscipleLink[]): DiscipleLink[] => [
  ...links.filter((link) => link.kind === "prospect" && link.disciplerId !== disciplerId),
  { disciplerId, discipleId, kind: "disciple" },
]

/**
 * Who disciples whom, who hopes to, and the names people typed about it. Every
 * change shows at once, and goes back if it can't be saved.
 */
export function useLinks({ data, change, reload }: Pick<Disciples, "data" | "change" | "reload">) {
  const { call, memberId: me } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  /** Two of them are called Josh, and it matters which. */
  const called = useMemo(() => fullNamesOf(data?.people ?? []), [data])
  /** What's on its way about one person. One after the other, so on slow signal the last tap is also the last one saved. */
  const lines = useRef(new Map<string, { saved: DiscipleLink[]; waiting: number; tail: Promise<unknown> }>())
  const typedLine = useRef<Promise<unknown>>(Promise.resolve())
  const here = useRef(false)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])

  /** Resolves to who they were taken from, as the server knows it. Null when that was nobody. */
  async function send(from: DiscipleLink[], to: DiscipleLink[]): Promise<string | null | undefined> {
    let was: string | null | undefined
    const next = disciplerIn(to)
    // A new discipler takes the place of the one before by themselves, and of their own hope.
    const gone = from.filter((link) => !to.some((one) => same(one, link)) && !(next && (link.kind === "disciple" || link.disciplerId === next)))
    const added = to.filter((link) => !from.some((one) => same(one, link)))
    for (const link of gone) await call("/api/admin/disciples", { method: "DELETE", body: link })
    for (const link of added) {
      // Who they're taken from, as far as this phone knows. If it's somebody else by now, the server says so instead.
      const insteadOf = link.kind === "disciple" ? disciplerIn(from) : undefined
      const answer = await call<{ was?: string | null }>("/api/admin/disciples", { method: "POST", body: { ...link, insteadOf } })
      if (link.kind === "disciple") was = answer.was
    }
    return was
  }

  /** Make who disciples this person, or hopes to, exactly `to`. `onOther` hears it when they were taken from somebody else than `from` says. */
  function save(person: DisciplePerson, from: DiscipleLink[], to: DiscipleLink[], onOther?: (was: string | null) => void): Promise<Outcome> {
    const { memberId } = person
    const line = lines.current.get(memberId) ?? { saved: from, waiting: 0, tail: Promise.resolve() }
    lines.current.set(memberId, line)
    change(withLinks(memberId, to))

    line.waiting++
    const sent = line.tail.then(async (): Promise<Outcome> => {
      try {
        const was = await send(line.saved, to)
        if (was !== undefined && was !== disciplerIn(to) && was !== (disciplerIn(line.saved) ?? null)) onOther?.(was)
        line.saved = to
        return true
      } catch (failure) {
        const now = someoneElse(failure)
        if (now) line.saved = givenTo(now.memberId, memberId, line.saved)
        if (line.waiting === 1) change(withLinks(memberId, line.saved))
        if (now) void reload()
        else toast.error(`Not saved for ${callName(person)}`, { description: messageOf(failure) })
        return now ?? false
      } finally {
        if (--line.waiting === 0) lines.current.delete(memberId)
      }
    })
    line.tail = sent
    return sent
  }

  const nowWith = (discipler: Discipler, disciple: DisciplePerson) =>
    discipler.memberId === me ? `${called(disciple)} is your disciple now` : `${called(discipler)} disciples ${called(disciple)} now`

  /** For what never takes anyone from somebody else. There's nothing to ask then, only to say. */
  function orSay(person: DisciplePerson, outcome: Outcome): boolean {
    if (typeof outcome === "boolean") return outcome
    toast.error(nowWith(outcome, person), { description: "Another leader changed it in the meantime, so it stays that way." })
    return false
  }

  /** Save something and offer the way back, in a message or to the list that asked for it. */
  async function withUndo(
    save: () => Promise<Outcome>,
    takeBack: () => Promise<Outcome>,
    said: string,
    { description, onShown, onUndone }: Options & { description?: string } = {},
  ): Promise<Outcome> {
    const undo = async () => {
      onShown?.(null)
      const outcome = await takeBack()
      if (outcome === true) onUndone?.()
      if (outcome === false) onShown?.(undo)
    }
    onShown?.(undo)
    const outcome = await save()
    if (outcome !== true) onShown?.(null)
    else if (!onShown) toast.success(said, { description, action: { label: "Undo", onClick: () => void undo() } })
    return outcome
  }

  function move(person: DisciplePerson, from: DiscipleLink[], to: DiscipleLink[], said: string, options?: Options & { description?: string }) {
    // Another leader may have taken theirs back while this one was being asked. Undo mustn't bring that back.
    let before = from
    const really = (was: string | null) => (before = was ? givenTo(was, person.memberId, from) : from.filter((link) => link.kind !== "disciple"))
    return withUndo(
      () => save(person, from, to, really),
      async () => {
        const outcome = await save(person, to, before)
        orSay(person, outcome)
        return outcome
      },
      said,
      options,
    )
  }

  /** Take names off the profiles they were typed on, or put them back. */
  function retype(typed: TypedName[], there: boolean): Promise<boolean> {
    const show = (shown: boolean) => typed.forEach(({ writer, as, typed: name }) => change(withTyped(writer.memberId, BOXES[as], name, shown)))
    show(there)
    const sent = typedLine.current.then(async () => {
      try {
        const body = { names: typed.map(({ writer, as, typed: name }) => ({ memberId: writer.memberId, box: BOXES[as], name })), there }
        await call("/api/admin/disciples/names", { method: "PATCH", body })
        return true
      } catch (failure) {
        show(!there)
        toast.error(`Not saved for ${theNames(typed.map(({ writer }) => writer))}`, { description: messageOf(failure) })
        return false
      }
    })
    typedLine.current = sent
    return sent
  }

  const theyWalkTogether = (discipler: Discipler, disciple: DisciplePerson) =>
    `${discipler.firstName} ${discipler.lastName} disciples ${called(disciple)} now. Talk with ${callName(discipler)} first, if you haven't yet. Every time they met stays on file.`

  function mayTake(disciple: DisciplePerson, from: Discipler, to: DisciplePerson, byItself: boolean) {
    const name = called(disciple)
    return confirm({
      title: `Move ${name} to ${to.memberId === me ? "you" : called(to)}?`,
      body:
        from.memberId === me ? `You disciple ${name} now. Tell them first, if you haven't yet. Every time you met stays on file.` : theyWalkTogether(from, disciple),
      confirmLabel: `Move ${name}`,
      cancelLabel: "Leave it as it is",
      tone: "default",
      byItself,
    })
  }

  /** Not their discipler any more, or no longer hoping to be. */
  async function end(disciplerId: string, person: DisciplePerson, said: string): Promise<boolean> {
    const from = linksOf(data!, person.memberId)
    const to = from.filter((link) => link.disciplerId !== disciplerId)
    return orSay(person, await move(person, from, to, said))
  }

  return {
    confirmDialog,
    end,

    /** Nobody disciples them, for now. Asks first when it's somebody else who does. */
    async release(person: DisciplePerson): Promise<boolean> {
      const now = disciplerOf(data!, person.memberId)
      if (!now) return true
      const name = called(person)
      const mayGo =
        now.memberId === me ||
        (await confirm({
          title: `Nobody for ${name}?`,
          body: theyWalkTogether(now, person),
          confirmLabel: "Nobody for now",
          cancelLabel: "Leave it as it is",
          tone: "default",
        }))
      return mayGo && end(now.memberId, person, `${name} has no discipler for now`)
    },

    /** Asks first when it would take them away from someone else, also when only the server knew that. Resolves to whether it was saved, like the others. */
    async give(discipler: DisciplePerson, disciple: DisciplePerson, options: Options = {}): Promise<boolean> {
      let from = linksOf(data!, disciple.memberId)
      let now: Discipler | null = disciplerOf(data!, disciple.memberId)
      if (now?.memberId === discipler.memberId) return true
      for (let tries = 0; ; tries++) {
        if (now && !(await mayTake(disciple, now, discipler, tries > 0))) return false
        const outcome = await move(disciple, from, givenTo(discipler.memberId, disciple.memberId, from), nowWith(discipler, disciple), {
          ...options,
          description: disciple.minor ? safeMeetings(callName(disciple)) : undefined,
        })
        // They've gone on to another page, where there's nowhere to ask.
        if (typeof outcome === "boolean" || !here.current) return orSay(disciple, outcome)
        now = outcome
        from = givenTo(now.memberId, disciple.memberId, from)
      }
    },

    async hope(discipler: DisciplePerson, person: DisciplePerson, options: Options = {}): Promise<boolean> {
      const from = linksOf(data!, person.memberId)
      if (from.some((link) => link.disciplerId === discipler.memberId)) return true
      const to: DiscipleLink[] = [...from, { disciplerId: discipler.memberId, discipleId: person.memberId, kind: "prospect" }]
      return orSay(person, await move(person, from, to, `You hope to disciple ${callName(person)}`, options))
    },

    /** Nobody, or not anymore: the names go off the profiles they were typed on, and stop asking who it is. */
    async forget(typed: TypedName[], options: Options = {}): Promise<void> {
      await withUndo(() => retype(typed, false), () => retype(typed, true), "Name removed", options)
    },
  }
}
