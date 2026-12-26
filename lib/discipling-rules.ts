import type { DiscipleLink, DisciplePerson, Lifeline, LifelineRole, Met, MetInWords, PersonDiscipling, StudyBrief } from "@/lib/api-types"
import { timeShort } from "@/lib/event-texts"
import { addDays, daysBetween, parseDay, weekday } from "@/lib/manila"

/** What the screens and the server agree on about discipleship. Safe on both sides. */

/** How many of a Lifeline's meetings the leaders' screens get by themselves. */
export const LATEST = 12

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const

export const ROLES: Record<LifelineRole, string> = { leader: "Leader", co_leader: "Co-leader", member: "Member" }
export const leads = (role: LifelineRole) => role !== "member"

/** 'Fridays, 7 PM'. Empty when it isn't set. */
export function meetsWhen({ day, startTime }: Pick<Lifeline, "day" | "startTime">): string {
  return [day !== null && `${WEEKDAYS[day]}s`, timeShort(startTime)].filter(Boolean).join(", ")
}

export const meetsOn = (lifeline: Pick<Lifeline, "day">, day: string) =>
  lifeline.day !== null && parseDay(day)?.getUTCDay() === lifeline.day

/** The next day it meets, `from` included. Null when it moves around. */
export const nextMeets = ({ day }: Pick<Lifeline, "day">, from: string): string | null =>
  day === null ? null : addDays(from, (day - parseDay(from)!.getUTCDay() + 7) % 7)

/**
 * The day "We met" begins with: the last one it usually meets, today included.
 * With another one on file since then, it's about today. And with today on file,
 * it's about an evening somebody forgot: the last usual one that isn't.
 */
export function likelyDay({ day }: Pick<Lifeline, "day">, onFile: string[], today: string): string {
  let usual = day === null ? today : addDays(nextMeets({ day }, addDays(today, 1))!, -7)
  if (!onFile.includes(today) && onFile.some((one) => one >= usual)) return today
  while (onFile.includes(usual)) usual = addDays(usual, day === null ? -1 : -7)
  return usual
}

/** From six in the evening. */
const isEvening = (startTime: string | null) => startTime !== null && startTime >= "18:00"

/** 'Tonight, 7 PM' or 'Today, 3 PM', on the day it meets. */
export const laterToday = ({ startTime }: Pick<Lifeline, "startTime">): string =>
  [isEvening(startTime) ? "Tonight" : "Today", timeShort(startTime)].filter(Boolean).join(", ")

/** "at Paolo's house", but "online, on Messenger" and "on Zoom": people type either. */
function where(place: string): string {
  if (/^(?:online|on|at|in|via)\b/i.test(place)) return place.charAt(0).toLowerCase() + place.slice(1)
  return `${/^(?:zoom|messenger|google meet|discord|video call)\b/i.test(place) ? "on" : "at"} ${place}`
}

function whenWords(day: string | null, today: string, startTime: string | null): string {
  if (day === null) return "this week"
  const ahead = daysBetween(today, day)
  if (ahead === 0) return isEvening(startTime) ? "tonight" : "today"
  if (ahead === 1) return "tomorrow"
  return `${ahead < 7 ? "on" : "next"} ${weekday(day)}`
}

/**
 * For the Lifeline's own group chat: when, where and what we're reading. It only
 * says what's on file. `day` is the next one, or null when it moves around.
 */
export function lifelineInvite(
  { startTime, place }: Pick<Lifeline, "startTime" | "place">,
  { day, today, reading }: { day: string | null; today: string; reading: { passage: string; link: string } | null },
): string {
  const details = [whenWords(day, today, startTime), timeShort(startTime), place && where(place)].filter(Boolean).join(", ")
  return `Lifeline ${details}.${reading ? ` We're reading ${reading.passage}: ${reading.link}` : ""}`
}

/** What they read that time: 'John 15:1-8'. Null when nobody said. */
export function whatTheyRead(met: Pick<Met, "studyId" | "passage">, studies: Pick<StudyBrief, "id" | "passage">[]): string | null {
  return met.passage ?? studies.find((study) => study.id === met.studyId)?.passage ?? null
}

/**
 * A good next lesson for someone: on through the series they're in, or else the
 * first one they haven't been through. A suggestion, never a requirement.
 * `covered` has the latest first; `studies` is in the library's order.
 */
export function nextStudy(studies: StudyBrief[], covered: string[]): StudyBrief | null {
  const done = new Set(covered)
  const at = studies.findIndex((study) => study.id === covered[0])
  const series = studies[at]?.series
  const further = series ? studies.slice(at + 1).find((study) => study.series === series && !done.has(study.id)) : undefined
  return further ?? studies.find((study) => !done.has(study.id)) ?? null
}

/** Said once, when someone who is or may be under 18 gets a discipler. */
export const safeMeetings = (name: string) =>
  `${name} is under 18, or has no birthday on file. Make sure a parent knows, and meet where other people are around.`

/**
 * A good next lesson for two people: on from what they last read on their own.
 * Whatever this person's Lifeline is going through, they'll read there anyway.
 */
export const nextForTwo = (studies: StudyBrief[], { covered, lastOneOnOne }: Pick<DisciplePerson, "covered" | "lastOneOnOne">) =>
  nextStudy(studies, [lastOneOnOne?.studyId ?? "", ...covered])

type NameOf = (memberId: string) => string | null

export function inWords(
  met: Met,
  { lifelines, studies }: { lifelines: Pick<Lifeline, "id" | "name">[]; studies: Pick<StudyBrief, "id" | "slug" | "title" | "passage">[] },
  nameOf: NameOf,
): MetInWords {
  const study = studies.find(({ id }) => id === met.studyId)
  return {
    ...met,
    lifeline: lifelines.find(({ id }) => id === met.lifelineId)?.name ?? null,
    leader: met.ledBy && nameOf(met.ledBy),
    study: study ? { slug: study.slug, title: study.title } : null,
    what: whatTheyRead(met, studies),
  }
}

/** One person's part in all of it, with names instead of ids. `met` is newest first. */
export function disciplingOf(
  memberId: string,
  about: { links: DiscipleLink[]; lifelines: Lifeline[]; met: Met[]; studies: Pick<StudyBrief, "id" | "slug" | "title" | "passage">[] },
  nameOf: NameOf,
): PersonDiscipling {
  const { links, lifelines, met } = about
  const named = (ids: string[]) => ids.flatMap((id) => (nameOf(id) ? [{ memberId: id, name: nameOf(id)! }] : []))
  const over = (kind: DiscipleLink["kind"]) => named(links.filter((link) => link.discipleId === memberId && link.kind === kind).map((link) => link.disciplerId))
  const under = (kind: DiscipleLink["kind"]) => named(links.filter((link) => link.disciplerId === memberId && link.kind === kind).map((link) => link.discipleId))
  return {
    discipler: over("disciple")[0] ?? null,
    hopedBy: over("prospect"),
    disciples: under("disciple"),
    hopesFor: under("prospect"),
    lifelines: lifelines.flatMap(({ id, name, active, people }) => {
      const role = people.find((person) => person.memberId === memberId)?.role
      return role ? [{ id, name, active, role }] : []
    }),
    met: met.filter((one) => one.people.includes(memberId)).map((one) => inWords(one, about, nameOf)),
  }
}
