import type { Met, Talked } from "@/lib/api-types"
import { addDays, daysBetween } from "@/lib/manila"

/**
 * Who hasn't been talked with for a while. It's about whoever walks with them,
 * and never about them: it only says when something last happened. Safe on both
 * sides.
 */

/** How far back the strip on someone's card goes. */
export const WEEKS = 12

/** What there was in one week, added up. */
export const TALKED = 1
export const STUDIED = 2
export const CAME = 4

/** With one more thing in the week that day was in. */
export function marked(weeks: number[], day: string, today: string, what: number): number[] {
  const ago = daysBetween(day, today)
  const at = WEEKS - 1 - Math.floor(ago / 7)
  return ago < 0 ? weeks : weeks.map((week, i) => (i === at ? week | what : week))
}

/** For each of the last twelve weeks, the oldest first, what there was. The last one is today and the six days before. */
export function weeksOf(today: string, days: { talked: string[]; studied: string[]; came: string[] }): number[] {
  const none = Array.from({ length: WEEKS }, () => 0)
  const all: [string[], number][] = [[days.talked, TALKED], [days.studied, STUDIED], [days.came, CAME]]
  return all.reduce((weeks, [when, what]) => when.reduce((so, day) => marked(so, day, today, what), weeks), none)
}

/** The first day of a week on the strip. */
export const weekBegins = (week: number, today: string) => addDays(today, -7 * (WEEKS - 1 - week) - 6)

/** Two weeks without a word is a while. Six is long. */
export const A_WHILE = 14
const LONG = 42

/** How a lace between two people is drawn. Dashed is the app's way to say "not yet". */
export type Lace = "tight" | "loose" | "dashed"

export function laceOf(talked: Pick<Talked, "day"> | null, today: string): Lace {
  const ago = talked ? daysBetween(talked.day, today) : Infinity
  return ago <= A_WHILE ? "tight" : ago <= LONG ? "loose" : "dashed"
}

/** Whoever has waited longest first, and whoever nobody has talked with before all of them. */
export const longestWaitFirst = (a: { talked: Talked | null }, b: { talked: Talked | null }) =>
  (a.talked?.day ?? "").localeCompare(b.talked?.day ?? "")

/** Reading the Bible together: every Lifeline, and one on one when they said what they read. */
export const wasStudy = (met: Pick<Met, "lifelineId" | "studyId" | "passage">) =>
  met.lifelineId !== null || met.studyId !== null || met.passage !== null
