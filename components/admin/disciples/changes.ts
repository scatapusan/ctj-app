import type { DiscipleLink, DisciplePerson, DisciplesResponse, Lifeline, Met } from "@/lib/api-types"
import { leads, nextMeets } from "@/lib/discipling-rules"

/** What a tap does to what's on the screen, ahead of the server: takes what's there, gives back what it becomes. */
export type Change = (data: DisciplesResponse) => DisciplesResponse

/** What changes about a Lifeline. For its people, who comes in or gets another role, and who goes. */
export interface LifelineChange extends Partial<Pick<Lifeline, "name" | "day" | "startTime" | "place" | "studyId" | "active">> {
  join?: Lifeline["people"]
  leave?: string[]
}

// ---- Looking things up -------------------------------------------------------------

type Known = Pick<DisciplesResponse, "people" | "links" | "lifelines">

export const personIn = ({ people }: Pick<Known, "people">, memberId: string | null) =>
  people.find((person) => person.memberId === memberId) ?? null

/** Everything about who disciples this person, or hopes to. */
export const linksOf = ({ links }: Pick<Known, "links">, discipleId: string) => links.filter((link) => link.discipleId === discipleId)

export function disciplerOf(data: Known, memberId: string): DisciplePerson | null {
  const link = linksOf(data, memberId).find(({ kind }) => kind === "disciple")
  return link ? personIn(data, link.disciplerId) : null
}

/** Their disciples, or the people they hope to disciple. */
export const walkingWith = ({ people, links }: Known, memberId: string, kind: DiscipleLink["kind"] = "disciple") => {
  const theirs = new Set(links.filter((link) => link.disciplerId === memberId && link.kind === kind).map((link) => link.discipleId))
  return people.filter((person) => theirs.has(person.memberId))
}

/** The open Lifelines someone is in, or only the ones they lead or help lead. */
export const lifelinesOf = <T extends Lifeline>(lifelines: T[], memberId: string, { leading = false } = {}) =>
  lifelines.filter((one) => one.active && one.people.some((person) => person.memberId === memberId && (!leading || leads(person.role))))

/** For sorting: whichever meets next comes first, today's included, and the ones that move around come last. */
export const soonestFirst =
  (today: string) =>
  (a: Pick<Lifeline, "day">, b: Pick<Lifeline, "day">): number =>
    (nextMeets(a, today) ?? "later").localeCompare(nextMeets(b, today) ?? "later")

/** What it's reading: a lesson chosen for this Lifeline, or else this week's. */
export function readingOf({ studyId }: Pick<Lifeline, "studyId">, { studies, thisWeekId }: Pick<DisciplesResponse, "studies" | "thisWeekId">) {
  const own = studies.find((study) => study.id === studyId)
  return { study: own ?? studies.find((study) => study.id === thisWeekId) ?? null, own: own !== undefined }
}

/** The server has the same rule: whoever recorded or led it, or an admin. */
export const mayChange = ({ ledBy, recordedBy }: Met, { memberId, isAdmin }: { memberId: string; isAdmin: boolean }) =>
  isAdmin || ledBy === memberId || recordedBy === memberId

// ---- Changing them -----------------------------------------------------------------

/** Who disciples this person, or hopes to, is now exactly this. */
export const withLinks =
  (discipleId: string, links: DiscipleLink[]): Change =>
  (data) => ({ ...data, links: [...data.links.filter((link) => link.discipleId !== discipleId), ...links] })

const newestFirst = (a: Met, b: Met) => b.day.localeCompare(a.day)
const later = (a: Met | null, b: Met) => (a && a.day > b.day ? a : b)

/** A meeting as it is now: with everyone who was there, and with its Lifeline. */
export const withMeeting =
  (met: Met): Change =>
  (data) => {
    const { people, lifelines } = withoutMeeting(met.id)(data)
    return {
      ...data,
      people: people.map((person) =>
        met.people.includes(person.memberId)
          ? {
              ...person,
              lastMet: later(person.lastMet, met),
              lastOneOnOne: met.lifelineId ? person.lastOneOnOne : later(person.lastOneOnOne, met),
              covered: met.studyId ? [met.studyId, ...person.covered.filter((id) => id !== met.studyId)] : person.covered,
            }
          : person,
      ),
      lifelines: lifelines.map((one) => (one.id === met.lifelineId ? { ...one, met: [met, ...one.met].sort(newestFirst) } : one)),
    }
  }

/** Without it, as well as this phone can tell. The next answer from the server knows what came before. */
export const withoutMeeting =
  (id: string): Change =>
  (data) => {
    const lifelines = data.lifelines.map((one) => ({ ...one, met: one.met.filter((met) => met.id !== id) }))
    const known = lifelines.flatMap((one) => one.met)
    const people = data.people.map((person) => {
      if (person.lastMet?.id !== id && person.lastOneOnOne?.id !== id) return person
      const lastOneOnOne = person.lastOneOnOne?.id === id ? null : person.lastOneOnOne
      const others = known.filter((met) => met.people.includes(person.memberId))
      return { ...person, lastOneOnOne, lastMet: [...(lastOneOnOne ? [lastOneOnOne] : []), ...others].sort(newestFirst)[0] ?? null }
    })
    return { ...data, people, lifelines }
  }

/** Taken back: the people and the Lifeline it was about, just as they were before. */
export const withMeetingUndone =
  (before: DisciplesResponse, met: Met, earlier: Met | null): Change =>
  (data) => {
    const about = new Set([...met.people, ...(earlier?.people ?? [])])
    return {
      ...data,
      people: data.people.map((person) => {
        const was = about.has(person.memberId) && personIn(before, person.memberId)
        return was ? { ...person, lastMet: was.lastMet, lastOneOnOne: was.lastOneOnOne, covered: was.covered } : person
      }),
      lifelines: data.lifelines.map((one) =>
        one.id === met.lifelineId ? { ...one, met: before.lifelines.find(({ id }) => id === one.id)?.met ?? one.met } : one,
      ),
    }
  }

export function changed<T extends Lifeline>(lifeline: T, { join = [], leave = [], ...values }: LifelineChange): T {
  const moving = new Set([...leave, ...join.map((person) => person.memberId)])
  return { ...lifeline, ...values, people: [...lifeline.people.filter((person) => !moving.has(person.memberId)), ...join] }
}

export const withLifeline =
  (id: string, change: LifelineChange): Change =>
  (data) => ({ ...data, lifelines: data.lifelines.map((one) => (one.id === id ? changed(one, change) : one)) })

/** One that was started a moment ago. */
export const withNewLifeline =
  (lifeline: Lifeline): Change =>
  (data) => ({ ...data, lifelines: [...data.lifelines.filter((one) => one.id !== lifeline.id), { ...lifeline, met: [] }] })

export const withPerson =
  (person: DisciplePerson): Change =>
  (data) => (personIn(data, person.memberId) ? data : { ...data, people: [person, ...data.people] })
