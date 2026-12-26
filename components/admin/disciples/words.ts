import { isIn, personIn } from "@/components/admin/disciples/changes"
import { callName } from "@/components/admin/person-line"
import type { DisciplePerson, DisciplesResponse, Lifeline, LifelineRole, LifelineWithMeetings, Met } from "@/lib/api-types"
import { daysBetween, shortDay } from "@/lib/manila"

/** 'Josh', 'Josh and Gab', 'Josh, Gab and Zeke'. */
export const andList = (names: string[]) => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`)

/** By what people call them. */
export const byName = (a: DisciplePerson, b: DisciplePerson) => callName(a).localeCompare(callName(b))

/** The same, for people. Always in the same order, so a row of names can be read at a glance. */
export const theNames = (people: DisciplePerson[]) => andList([...people].sort(byName).map(callName))

/** 'You and Josh', 'You, Gab and Josh'. */
export const youAnd = (people: DisciplePerson[]) => andList(["You", ...[...people].sort(byName).map(callName)])

/** 'today', 'yesterday', or 'Dec 12'. */
export function onDay(day: string, today: string): string {
  const ago = daysBetween(day, today)
  // Held together, so "Dec" and "12" don't end up on two lines.
  return ago === 0 ? "today" : ago === 1 ? "yesterday" : shortDay(day, today).replace(/ /g, "\u00a0")
}

/** 'Paolo leads, Josh and Nate help'. */
export function whoLeads({ people }: Pick<Lifeline, "people">, data: Pick<DisciplesResponse, "people">): string {
  const called = (role: LifelineRole) => people.filter((one) => one.role === role).flatMap((one) => personIn(data, one.memberId) ?? [])
  const [leading, helping] = [called("leader"), called("co_leader")]
  return (
    [
      leading.length > 0 && `${theNames(leading)} ${leading.length === 1 ? "leads" : "lead"}`,
      helping.length > 0 && `${theNames(helping)} ${helping.length === 1 ? "helps" : "help"}`,
    ]
      .filter(Boolean)
      .join(", ") || "Nobody leads it yet"
  )
}

/** How a Lifeline is spoken of to someone who's in it, and to anyone else. One on one, it's always 'you'. */
export const youOrThey = (lifeline: Lifeline | null, me: string) => (!lifeline || isIn(lifeline, me) ? "you" : "they")

/** 'You read this on Dec 12', so no Lifeline goes through a lesson twice without meaning to. */
export function whenRead(studyId: string, lifeline: LifelineWithMeetings, { today, me }: { today: string; me: string }): string | null {
  const day = lifeline.met.find((one) => one.studyId === studyId)?.day ?? lifeline.read[studyId]
  return day ? `${youOrThey(lifeline, me) === "you" ? "You" : "They"} read this on ${shortDay(day, today)}` : null
}

export const howManyThere = (count: number) => `${count} ${count === 1 ? "was" : "were"} there`

/** 'You' or 'Josh'. Null when they're no longer on file. */
export function whoRecorded({ recordedBy }: Pick<Met, "recordedBy">, data: Pick<DisciplesResponse, "people">, me: string): string | null {
  if (recordedBy === me) return "You"
  const person = personIn(data, recordedBy)
  return person && callName(person)
}
