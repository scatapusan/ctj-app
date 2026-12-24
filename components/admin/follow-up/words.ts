import type { CarePerson, FollowUpAction } from "@/lib/api-types"
import { daysBetween, manilaDay, shortDay } from "@/lib/manila"

/** Who saved it, on the phone it was saved from. The server only sends first names. */
export const ME = "You"

/** What makes this person worth a message. */
export function whyThem({ kind, last, invitedBy }: CarePerson, today: string): string {
  if (!last) return ""
  const when = shortDay(last.day, today)
  if (kind !== "first-timer") return `Last here ${when}`
  return `First time at ${last.name}, ${when}${invitedBy ? `. Invited by ${invitedBy}` : ""}`
}

/** The same, for one line on the home screen. */
export function whyThemShort({ kind, last }: CarePerson, today: string): string {
  if (!last) return ""
  return `${kind === "first-timer" ? "First time" : "Last here"} ${shortDay(last.day, today)}`
}

const SAID: Record<FollowUpAction, (by: string) => string> = {
  claimed: (by) => (by === ME ? "You're on it" : `${by} is on it`),
  messaged: (by) => `${by} messaged`,
  replied: (by) => `They replied to ${by === ME ? "you" : by}`,
  coming: (by) => `They're coming, ${by === ME ? "you" : by} heard`,
  wrong_number: (by) => `Wrong number, ${by === ME ? "you" : by} tried`,
  not_now: (by) => `${by} marked "Not now"`,
  moved: (by) => `${by} marked "Moved away"`,
}

/** "Paolo messaged, Dec 23" */
export function whoHasIt({ action, by, at }: NonNullable<CarePerson["latest"]>, today: string): string {
  const day = manilaDay(at)
  const ago = daysBetween(day, today)
  return `${SAID[action](by)}, ${ago === 0 ? "today" : ago === 1 ? "yesterday" : shortDay(day, today)}`
}

const REACHED = new Set<FollowUpAction>(["messaged", "replied", "coming"])
const SETTLED = new Set<FollowUpAction>(["not_now", "moved"])

/** Someone has got through to them since they came onto the list. */
export const isReached = ({ latest }: CarePerson) => latest !== null && REACHED.has(latest.action)
/** Off the list until they come again. */
export const isSettled = ({ latest }: CarePerson) => latest !== null && SETTLED.has(latest.action)
export const isWaiting = (person: CarePerson) => !isReached(person) && !isSettled(person)
