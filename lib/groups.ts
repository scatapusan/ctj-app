/**
 * Splitting the room into groups, and drawing a name.
 *
 * Plain functions over ids. Chance comes in as an argument, so a test can take
 * it out and check the rules that matter in a room of teenagers: nobody is left
 * out, nobody is in two places, and no group is much bigger than another.
 */

export interface Groupable {
  id: string
  /** Youth, YA, or null when there's no birthday on file. */
  bracket: "youth" | "ya" | null
  leader: boolean
}

export interface GroupRules {
  /** About how many in each. Rooms don't divide evenly, so it's a target. */
  size: number
  /** Keep Youth and YA in separate groups. */
  apart: boolean
  /** Give every group a leader before any group gets a second one. */
  leaderEach: boolean
}

export interface Group {
  /** Who it's for. Null is everyone. */
  bracket: "youth" | "ya" | null
  /** Leaders first. */
  ids: string[]
}

export type Shuffle = <T>(items: readonly T[]) => T[]

export const FEWEST_FOR_GROUPS = 6

/**
 * How many groups gets closest to the size asked for. Never so many that
 * somebody ends up as the only one in a group who isn't leading it.
 */
function groupsFor(others: number, leaders: number, size: number): number {
  const people = others + leaders
  const fewer = Math.max(1, Math.floor(people / size))
  const more = fewer + 1
  const closest = Math.abs(people / more - size) < Math.abs(people / fewer - size) ? more : fewer
  return others > 0 ? Math.min(closest, Math.max(1, Math.floor(others / 2))) : closest
}

function smallest(groups: Group[]): Group {
  return groups.reduce((best, group) => (group.ids.length < best.ids.length ? group : best))
}

/** Leaders one at a time around the groups, then everyone else to whichever is smallest. */
function deal(bracket: Group["bracket"], count: number, leaders: Groupable[], others: Groupable[]): Group[] {
  const groups: Group[] = Array.from({ length: count }, () => ({ bracket, ids: [] }))
  leaders.forEach((leader, i) => groups[i % count].ids.push(leader.id))
  for (const person of others) smallest(groups).ids.push(person.id)
  return groups
}

export function makeGroups(people: Groupable[], { size, apart, leaderEach }: GroupRules, shuffle: Shuffle): Group[] {
  if (people.length === 0) return []
  const mixed = shuffle(people)
  const leaders = leaderEach ? mixed.filter((person) => person.leader) : []
  const others = leaderEach ? mixed.filter((person) => !person.leader) : mixed

  const youth: Groupable[] = []
  const ya: Groupable[] = []
  // With no birthday on file someone may well be a minor, so they go with Youth.
  for (const person of others) (person.bracket === "ya" ? ya : youth).push(person)

  // One person can't be a group. Being alone with a leader isn't one either, and
  // with a minor it isn't something this app should set up. They join the others.
  const separate =
    apart && youth.length > 1 && ya.length > 1 && youth.some((person) => person.bracket === "youth")
  if (!separate) return deal(null, groupsFor(others.length, leaders.length, size), leaders, others)

  const leadersPerPerson = leaders.length / others.length
  const youthGroups = groupsFor(youth.length, youth.length * leadersPerPerson, size)
  const yaGroups = groupsFor(ya.length, ya.length * leadersPerPerson, size)

  // Every group gets one before any gets two. When there aren't enough to go
  // round, Youth come first. Leaders who are Youth themselves lead Youth.
  const rounds = Math.floor(leaders.length / (youthGroups + yaGroups))
  const left = leaders.length % (youthGroups + yaGroups)
  const forYouth = rounds * youthGroups + Math.min(left, youthGroups)
  const youngestFirst = [
    ...leaders.filter((leader) => leader.bracket !== "ya"),
    ...leaders.filter((leader) => leader.bracket === "ya"),
  ]
  return [
    ...deal("youth", youthGroups, youngestFirst.slice(0, forYouth), youth),
    ...deal("ya", yaGroups, youngestFirst.slice(forYouth), ya),
  ]
}

export function notInGroups<T extends Groupable>(groups: Group[], present: T[]): T[] {
  const placed = new Set(groups.flatMap((group) => group.ids))
  return present.filter((person) => !placed.has(person.id))
}

/**
 * People who came in after the groups were made. Each goes to the smallest group
 * that fits them, and nobody already in a group moves.
 */
export function addArrivals(groups: Group[], present: Groupable[], { leaderEach }: Pick<GroupRules, "leaderEach">): Group[] {
  const next = groups.map((group) => ({ ...group, ids: [...group.ids] }))
  if (next.length === 0) return next
  const leaders = new Set(present.filter((person) => person.leader).map((person) => person.id))
  for (const person of notInGroups(groups, present)) {
    if (leaderEach && person.leader) {
      const without = next.filter((group) => !group.ids.some((id) => leaders.has(id)))
      smallest(without.length > 0 ? without : next).ids.unshift(person.id)
      continue
    }
    const fits = next.filter((group) => group.bracket === null || group.bracket === (person.bracket ?? "youth"))
    smallest(fits.length > 0 ? fits : next).ids.push(person.id)
  }
  return next
}

export interface Draw {
  /** Everyone drawn so far, in order. The last one is the name on the screen. */
  picked: string[]
  /** Drawn but not in the room. They go to the back of the line. */
  away: string[]
}

export const NO_DRAW: Draw = { picked: [], away: [] }

/**
 * Draw one person. Nobody comes up twice until everybody has, and then it starts
 * over by itself, without the same name twice in a row.
 */
export function drawNext(present: string[], { picked, away }: Draw, below: (n: number) => number): Draw {
  const pick = (from: string[]) => from[below(from.length)]
  const fresh = present.filter((id) => !picked.includes(id) && !away.includes(id))
  if (fresh.length > 0) return { picked: [...picked, pick(fresh)], away }
  // Only people who were out of the room are left. They may be back.
  const back = present.filter((id) => away.includes(id))
  if (back.length > 0) return { picked: [...picked, pick(back)], away: [] }
  return startOver(present, picked.at(-1), [], below)
}

/** The person just drawn isn't here: take them off the list and draw someone else. */
export function drawInstead(present: string[], { picked, away }: Draw, below: (n: number) => number): Draw {
  const missing = picked.at(-1)
  if (!missing) return drawNext(present, { picked, away }, below)
  const others = present.filter((id) => id !== missing)
  const kept = { picked: picked.slice(0, -1), away: away.filter((id) => id !== missing) }
  const everyoneHad = others.every((id) => kept.picked.includes(id))
  if (everyoneHad) return startOver(present, missing, [missing], below)
  const next = drawNext(others, kept, below)
  return { ...next, away: [...next.away, missing] }
}

function startOver(present: string[], notAgain: string | undefined, away: string[], below: (n: number) => number): Draw {
  const others = present.filter((id) => id !== notAgain)
  const from = others.length > 0 ? others : present
  return { picked: from.length > 0 ? [from[below(from.length)]] : [], away }
}

/** A whole number from 0 up to but not including n, every one equally likely. */
export function randomBelow(n: number): number {
  const range = 2 ** 32
  const fair = range - (range % n)
  const roll = new Uint32Array(1)
  do crypto.getRandomValues(roll)
  while (roll[0] >= fair)
  return roll[0] % n
}

export const shuffled: Shuffle = (items) => {
  const deck = [...items]
  for (let i = deck.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1)
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}
