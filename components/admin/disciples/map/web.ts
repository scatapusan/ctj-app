import { disciplerOf, walkingWith } from "@/components/admin/disciples/changes"
import { byName } from "@/components/admin/disciples/words"
import { callName } from "@/components/admin/person-line"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"

/** Someone in the middle, with the people they disciple around them. */
export interface Web {
  hub: DisciplePerson
  around: DisciplePerson[]
}

/**
 * Everyone on the map: a web for each person who disciples someone, leaders who
 * don't yet, and whoever has no discipler. A leader isn't waiting for one.
 */
export function websOf(data: DisciplesResponse, me: string): { webs: Web[]; free: DisciplePerson[]; waiting: DisciplePerson[] } {
  const all = data.people.map((hub) => ({ hub, around: walkingWith(data, hub.memberId).sort(byName) }))
  const meFirst = (a: DisciplePerson, b: DisciplePerson) => Number(b.memberId === me) - Number(a.memberId === me) || byName(a, b)
  const webs = all.filter(({ around }) => around.length > 0).sort((a, b) => meFirst(a.hub, b.hub))
  return {
    webs,
    free: all.flatMap(({ hub, around }) => (hub.leader && around.length === 0 ? [hub] : [])).sort(meFirst),
    // Also somebody who disciples others already.
    waiting: data.people.filter((person) => !person.leader && !disciplerOf(data, person.memberId)),
  }
}

/** 'You', 'Josh', or 'Josh M.' when there's more than one Josh. */
export function namesOf(people: DisciplePerson[], me: string): (person: Pick<DisciplePerson, "memberId" | "firstName" | "lastName" | "nickname">) => string {
  const often = new Map<string, number>()
  for (const person of people) often.set(callName(person), (often.get(callName(person)) ?? 0) + 1)
  return (person) => {
    const name = callName(person)
    if (person.memberId === me) return "You"
    return often.get(name)! > 1 && person.lastName ? `${name} ${person.lastName[0]}.` : name
  }
}

/** For a question or a message, where there's room: 'Josh', or 'Joshua Magno' when there's more than one Josh. */
export function fullNamesOf(people: DisciplePerson[]): (person: Pick<DisciplePerson, "memberId" | "firstName" | "lastName" | "nickname">) => string {
  const often = new Map<string, number>()
  for (const person of people) often.set(callName(person), (often.get(callName(person)) ?? 0) + 1)
  return (person) => ((often.get(callName(person)) ?? 0) > 1 ? `${person.firstName} ${person.lastName}`.trim() : callName(person))
}

/** The box a web is drawn in, in its own units. It's stretched to the width there is. */
export const WIDTH = 328
/** The room one person takes: a face, a name and a day. */
const ROOM = { width: 84, height: 96 }
/** Around everyone. */
const EDGE = 10
/** How far a face is above the middle of the face and its words together. A lace goes from face to face. */
export const FACE_ABOVE = { hub: 12, around: 18 }

export interface Point {
  x: number
  y: number
}

export interface Places {
  height: number
  hub: Point
  around: Point[]
}

/** Where everyone stands. One or two are beside the middle, and more of them go around it, all as far from each other. */
export function placesFor(count: number): Places {
  const flat = ROOM.height + 2 * EDGE
  if (count === 1) return { height: flat, hub: { x: WIDTH * 0.3, y: flat / 2 }, around: [{ x: WIDTH * 0.74, y: flat / 2 }] }
  if (count === 2) {
    const beside = (side: number) => ({ x: WIDTH / 2 + side * (WIDTH / 2 - ROOM.width / 2), y: flat / 2 })
    return { height: flat, hub: { x: WIDTH / 2, y: flat / 2 }, around: [beside(-1), beside(1)] }
  }
  const rx = (WIDTH - ROOM.width) / 2
  // Taller for more people, so that nobody stands on somebody's name.
  const around = count * (ROOM.width + 8)
  const ry = Math.max(rx + 14, Math.sqrt(Math.max(0, 2 * (around / (2 * Math.PI)) ** 2 - rx ** 2)))
  const points = evenly(count, rx, ry)
  // Only as tall as they need: nobody stands at the very bottom when there are three of them.
  const top = EDGE + ROOM.height / 2 - Math.min(...points.map(({ y }) => y))
  const hub = { x: WIDTH / 2, y: top }
  return {
    height: top + Math.max(...points.map(({ y }) => y)) + ROOM.height / 2 + EDGE,
    hub,
    around: points.map(({ x, y }) => ({ x: hub.x + x, y: hub.y + y })),
  }
}

/** Points on an oval, from the top, as far apart along its edge. Equal corners would crowd its narrow ends. */
function evenly(count: number, rx: number, ry: number): Point[] {
  const STEPS = 720
  const at = (step: number) => ({ x: rx * Math.sin((2 * Math.PI * step) / STEPS), y: -ry * Math.cos((2 * Math.PI * step) / STEPS) })
  const along = [0]
  for (let step = 1; step <= STEPS; step++) {
    const [a, b] = [at(step - 1), at(step)]
    along.push(along[step - 1] + Math.hypot(b.x - a.x, b.y - a.y))
  }
  return Array.from({ length: count }, (_, i) => at(along.findIndex((length) => length >= (i / count) * along[STEPS])))
}
