"use client"

import { useState } from "react"
import { pairOf, writtenLifelines, writtenNames, type WrittenLifeline, type WrittenName } from "@/components/admin/disciples/written-names"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"

interface Sorted {
  /** What a leader can say yes to. */
  sure: WrittenName[]
  /** What needs a choice. */
  unsure: WrittenName[]
  lifelines: WrittenLifeline[]
  /** What only someone who knows them can work out: it fits nobody on file, or too many. */
  unknown: WrittenName[]
}

const sorted = new WeakMap<DisciplesResponse, Sorted>()

/** Every name, matched with everyone. Mine asks for it three times over, and phones are slow, so it's done once for each answer. */
export function sortOut(data: DisciplesResponse, me: string): Sorted {
  const before = sorted.get(data)
  if (before) return before
  // Someone hopes to disciple this very leader. That's not for them to read here.
  const names = writtenNames(data).filter(({ as, people }) => as !== "prospect" || !people.some((person) => person.memberId === me))
  const people = names.filter((name) => name.as !== "lifeline leader")
  const now = {
    sure: people.filter((name) => name.sure),
    unsure: people.filter((name) => !name.sure && name.people.length > 0),
    lifelines: writtenLifelines(names, data.lifelines),
    unknown: names.filter((name) => (name.as === "lifeline leader" ? !name.sure : name.people.length === 0)),
  }
  sorted.set(data, now)
  return now
}

export const keyOf = ({ writer, as, typed }: WrittenName) => `${writer.memberId} ${as} ${typed}`

/**
 * The names as this leader has seen them. A connected one stays where it was
 * until they leave, so nothing slides under a thumb on its way down the list.
 */
export function useSeen<T>(open: T[], key: (item: T) => string): { item: T; open: boolean }[] {
  const [seen, setSeen] = useState<T[]>([])
  const fresh = open.filter((item) => !seen.some((one) => key(one) === key(item)))
  if (fresh.length > 0) setSeen([...seen, ...fresh])
  // As it is now, for as long as it's a question: another leader may have started that Lifeline since.
  const now = new Map(open.map((item) => [key(item), item]))
  return seen.map((item) => ({ item: now.get(key(item)) ?? item, open: now.has(key(item)) }))
}

export type Seen = ReturnType<typeof useSeen<WrittenName>>

/** Together by who the discipler would be: it's quicker to go through one person's disciples than to start over at each name. */
export function byDiscipler(names: Seen): { discipler: DisciplePerson; names: Seen }[] {
  const groups = new Map<string, { discipler: DisciplePerson; names: Seen }>()
  for (const name of names) {
    const { discipler } = pairOf(name.item, name.item.people[0])
    const group = groups.get(discipler.memberId) ?? { discipler, names: [] }
    group.names.push(name)
    groups.set(discipler.memberId, group)
  }
  return [...groups.values()].sort((a, b) => b.names.length - a.names.length)
}
