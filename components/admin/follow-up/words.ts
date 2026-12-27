import type { CarePerson } from "@/lib/api-types"
import { ME } from "@/lib/follow-ups"
import { daysBetween, manilaDay, shortDay } from "@/lib/manila"

/** What makes this person worth a message. */
export function whyThem({ kind, last, invitedBy }: CarePerson, today: string): string {
  if (!last) return ""
  // Held together, so "Dec" and "25" don't end up on two lines.
  const when = shortDay(last.day, today).replace(/ /g, "\u00a0")
  if (kind !== "first-timer") return `Last here ${when}`
  return `First time at ${last.name}, ${when}${invitedBy ? `. Invited by ${invitedBy}` : ""}`
}

/** The same, for one line on the home screen. */
export function whyThemShort({ kind, last }: CarePerson, today: string): string {
  if (!last) return ""
  return `${kind === "first-timer" ? "First time" : "Last here"} ${shortDay(last.day, today)}`
}

const SAID: Record<NonNullable<CarePerson["latest"]>["action"], (by: string) => string> = {
  claimed: (by) => (by === ME ? "You're on it" : `${by} is on it`),
  messaged: (by) => `${by} messaged`,
  called: (by) => `${by} called`,
  talked: (by) => `${by} talked with them`,
  replied: (by) => `They replied to ${by === ME ? "you" : by}`,
  coming: (by) => `They're coming, ${by === ME ? "you" : by} heard`,
  wrong_number: (by) => `Wrong number, ${by === ME ? "you" : by} tried`,
  not_now: (by) => `${by} marked "Not now"`,
  moved: (by) => `${by} marked "Moved away"`,
  disciples: (by) => (by === ME ? "You disciple them now" : `${by} disciples them now`),
  lifeline: (by) => `${by} added them to a Lifeline`,
}

/** "Paolo messaged, Dec 23" */
export function whoHasIt({ action, by, at }: NonNullable<CarePerson["latest"]>, today: string): string {
  const day = manilaDay(at)
  const ago = daysBetween(day, today)
  return `${SAID[action](by)}, ${ago === 0 ? "today" : ago === 1 ? "yesterday" : shortDay(day, today)}`
}
