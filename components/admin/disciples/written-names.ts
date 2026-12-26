import type { DisciplePerson, DisciplesResponse, Lifeline } from "@/lib/api-types"
import { lifelinesOf } from "@/components/admin/disciples/changes"
import { matchName, splitNames, type NameBox, type NameMatch } from "@/lib/name-match"

/**
 * The names people typed on their profiles, and who on file they may mean. A
 * leader says yes to each. What has an answer already isn't listed: once someone
 * has a discipler, it no longer matters who wrote what about it.
 */
export interface WrittenName extends NameMatch<DisciplePerson> {
  writer: DisciplePerson
  /** Just as they typed it. */
  typed: string
  /** What they wrote this person is to them. */
  as: "discipler" | "disciple" | "prospect" | "lifeline leader"
}

/** The box on their profile that each of them was typed in. */
export const BOXES: Record<WrittenName["as"], NameBox> = { discipler: "discipler", disciple: "disciples", prospect: "prospects", "lifeline leader": "lifelineLeader" }

/** For a box that asks for one name. "Ate Hannah / Kuya Pao" is two, and the first who fits is taken. */
function matchOne(typed: string, people: DisciplePerson[]): NameMatch<DisciplePerson> {
  const whole = matchName(typed, people)
  if (whole.people.length > 0) return whole
  return splitNames(typed).map((name) => matchName(name, people)).find((match) => match.people.length > 0) ?? whole
}

/** Two people called Josh, and one of them leads a Lifeline: that's who was meant as a Lifeline leader. */
function matchLeader(typed: string, people: DisciplePerson[], lifelines: Lifeline[]): NameMatch<DisciplePerson> {
  const match = matchOne(typed, people)
  const leading = match.people.filter((person) => lifelinesOf(lifelines, person.memberId, { leading: true }).length > 0)
  return !match.sure && leading.length === 1 ? { people: leading, sure: true } : match
}

export function writtenNames({ people, links, lifelines }: Pick<DisciplesResponse, "people" | "links" | "lifelines">): WrittenName[] {
  const taken = new Set(links.filter((link) => link.kind === "disciple").map((link) => link.discipleId))
  const linked = new Set(links.map((link) => `${link.disciplerId} ${link.discipleId}`))
  const found: WrittenName[] = []

  for (const writer of people) {
    const { discipler, disciples, prospects, lifelineLeader } = writer.wrote
    const others = people.filter((person) => person !== writer)

    if (discipler && !taken.has(writer.memberId)) found.push({ writer, typed: discipler, as: "discipler", ...matchOne(discipler, others) })
    // Someone who leads a Lifeline often writes their own name here.
    if (lifelineLeader && lifelinesOf(lifelines, writer.memberId).length === 0) found.push({ writer, typed: lifelineLeader, as: "lifeline leader", ...matchLeader(lifelineLeader, people, lifelines) })

    for (const [as, text] of [["disciple", disciples], ["prospect", prospects]] as const) {
      for (const typed of splitNames(text ?? "")) {
        const { people: fits, sure } = matchName(typed, others)
        const meant = sure ? fits.slice(0, 1) : fits
        const open = meant.filter((person) => !taken.has(person.memberId))
        const settled = meant.some((person) => linked.has(`${writer.memberId} ${person.memberId}`)) || (meant.length > 0 && open.length === 0)
        if (!settled) found.push({ writer, typed, as, people: open, sure })
      }
    }
  }
  return withoutRepeats(found)
}

/** Kyla wrote that Hannah disciples her, and Hannah wrote Kyla's name. That's one question, not two. */
function withoutRepeats(names: WrittenName[]): WrittenName[] {
  const asked = new Set<string>()
  return names.filter(({ writer, as, people: [person], sure }) => {
    if (!sure || as === "lifeline leader") return true
    const [discipler, disciple] = as === "discipler" ? [person, writer] : [writer, person]
    const pair = `${discipler.memberId} ${disciple.memberId}`
    if (asked.has(pair)) return false
    asked.add(pair)
    return true
  })
}

/** Who is meant, seen from the discipler's side. Only for a name we're sure about, or that a leader has picked. */
export const pairOf = ({ writer, as }: WrittenName, person: DisciplePerson) =>
  as === "discipler" ? { discipler: person, disciple: writer } : { discipler: writer, disciple: person }

export interface WrittenLifeline {
  leader: DisciplePerson
  /** Who wrote their name, and isn't in a Lifeline yet. */
  people: DisciplePerson[]
  /** What they wrote, and the leader too if they wrote their own name. */
  names: WrittenName[]
  /** The open Lifelines they lead or help lead already. */
  leading: Lifeline[]
}

/** The Lifelines people wrote about, by who leads them. The biggest first. */
export function writtenLifelines(names: WrittenName[], lifelines: Lifeline[]): WrittenLifeline[] {
  const groups = new Map<string, WrittenLifeline>()
  for (const name of names) {
    const { writer, as, sure, people: [leader] } = name
    if (as !== "lifeline leader" || !sure) continue
    const group = groups.get(leader.memberId) ?? { leader, people: [], names: [], leading: lifelinesOf(lifelines, leader.memberId, { leading: true }) }
    group.names.push(name)
    if (writer !== leader) group.people.push(writer)
    groups.set(leader.memberId, group)
  }
  return [...groups.values()].sort((a, b) => b.people.length - a.people.length)
}
