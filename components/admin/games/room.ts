import { callName } from "@/components/admin/person-line"
import type { DoorPerson } from "@/lib/api-types"
import type { Group, Groupable } from "@/lib/groups"

/** Someone who is here. */
export interface RoomPerson extends Groupable {
  name: string
}

/** What they're called and one letter of their surname, for screens the whole room can see. */
export function roomName(person: Pick<DoorPerson, "firstName" | "lastName" | "nickname">): string {
  const called = callName(person).trim()
  // Some nicknames already carry it: "Sam T" is what tells him from the other Sam.
  const initial = /\s\S\.?$/.test(called) ? undefined : person.lastName.trim()[0]
  return initial ? `${called} ${initial.toUpperCase()}.` : called
}

export function whoIsHere(people: DoorPerson[]): RoomPerson[] {
  return people
    .filter((person) => person.state === "attended")
    .map((person) => {
      const group = person.retreat?.category ?? person.group
      return {
        id: person.memberId,
        name: roomName(person),
        bracket: group === "kids" ? "youth" : group,
        leader: person.core,
      }
    })
}

/** Places everybody in Marikina knows. More than one room will need. */
const NAMES = [
  "Riverbanks", "Kapitan Moy", "Shoe Museum", "River Park", "Concepcion", "Tumana", "Sta. Elena", "Sports Center",
  "Barangka", "Lilac", "Malanday", "Parang", "San Roque", "Nangka", "Calumpang", "Sto. Niño",
  "Tañong", "Fortune", "Shoe Avenue", "Marikina Heights",
]

const groupName = (index: number) => NAMES[index] ?? `Group ${index + 1}`

export const BRACKET_LABEL = { youth: "Youth", ya: "YA" }

export interface NamedGroup {
  name: string
  bracket: Group["bracket"]
  people: RoomPerson[]
}

export function withNames(groups: Group[], room: RoomPerson[]): NamedGroup[] {
  const byId = new Map(room.map((person) => [person.id, person]))
  return groups.map((group, i) => ({
    name: groupName(i),
    bracket: group.bracket,
    // Someone whose check-in was undone at the door is simply not in it any more.
    people: group.ids.flatMap((id) => byId.get(id) ?? []),
  }))
}

/** For the group chat, so everyone finds their own name without asking. */
export function groupsAsText(eventName: string, groups: NamedGroup[]): string {
  const lines = groups.map(
    ({ name, people }) => `${name}: ${people.map((person) => (person.leader ? `${person.name} (leader)` : person.name)).join(", ")}`,
  )
  return [`Our groups at ${eventName}`, ...lines].join("\n\n")
}
