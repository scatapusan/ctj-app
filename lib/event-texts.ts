import { daysBetween, howFar, manilaDay, monthName, parseDay, shortDay, startTimeLabel, weekday } from "@/lib/manila"

/**
 * The words leaders paste into Messenger, with the details filled in from the
 * event so nobody posts the wrong date. Whoever sends one can still change it;
 * the app never sends anything itself.
 *
 * A message only says what we know. No time on file, no time in the text.
 *
 * English, like the rest of the app. The "po" in letters to parents stays: here,
 * that's how you are polite in English too.
 */

export interface EventForText {
  name: string
  day: string
  startTime: string | null
  location: string | null
  mode: "checkin" | "retreat"
}

/** 'Sunday, Jan 24'. No year: these are always about the next few weeks. */
export const whenShort = (day: string) => `${weekday(day)}, ${shortDay(day, day)}`

/** 'Sunday, January 24' for a letter to parents. */
export function whenLong(day: string): string {
  const date = parseDay(day)
  return date ? `${weekday(day)}, ${monthName(day)} ${date.getUTCDate()}` : day
}

/** '2 PM', or '2:30 PM' when it isn't on the hour. */
export const timeShort = (time: string | null) => startTimeLabel(time).replace(":00", "")

/** 'Today', 'Tomorrow', 'In 5 days', 'Yesterday'. Longer ago than that, the date says more. */
export const howSoon = (day: string, today: string) => (daysBetween(today, day) < -1 ? shortDay(day, today) : howFar(day, today))

const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ")

/** For the group chat. */
export function inviteForGroup(event: EventForText, link: string, today = manilaDay()): string {
  const details = list(whenShort(event.day), timeShort(event.startTime), event.location)
  if (event.mode === "retreat") return `Join us for ${event.name}! ${details}. Sign up here so we can count you in: ${link}`
  // On the day itself the link opens the check-in, so nobody is asked to tap it from home.
  const why = event.day > today ? "Coming? Tell us here" : "Details here"
  return `See you at ${event.name}! ${details}. Bring the friend you've been meaning to invite. ${why}: ${link}`
}

/** For a parent or guardian, so more formal, and it says who to ask. */
export function inviteForParents(event: EventForText, link: string): string {
  const when = list(whenLong(event.day), startTimeLabel(event.startTime))
  const where = event.location ? `, at ${event.location}` : ""
  const what =
    event.mode === "retreat"
      ? `CTJCC Marikina Youth and Young Adults is holding ${event.name} on ${when}${where}. The sign-up form is here: ${link}`
      : `We'd like to invite your child to ${event.name} with CTJCC Marikina Youth and Young Adults on ${when}${where}.`
  return `Good day po! ${what} If you have any questions, please message me po. Thank you!`
}

/** Short enough to put on a story, over the poster. */
export function inviteForStory(event: EventForText): string {
  return [whenShort(event.day), timeShort(event.startTime), event.location, "See you there!"].filter(Boolean).join(". ")
}

/** 'today', 'yesterday', 'on Sunday' or 'on Nov 22'. */
export function whenWas(day: string, today: string): string {
  const ago = daysBetween(day, today)
  if (ago <= 0) return "today"
  if (ago === 1) return "yesterday"
  return `on ${ago < 7 ? weekday(day) : shortDay(day, today)}`
}

interface RecapNumbers {
  day: string
  today: string
  attended: number
  headcount: number | null
  firstTimers: string[]
  next: { day: string; startTime: string | null } | null
}

/** After the event. Numbers only: this one goes to everybody. */
export function recapForGroup({ day, today, attended, headcount, firstTimers, next }: RecapNumbers): string {
  const people = Math.max(attended, headcount ?? 0)
  const isNew = firstTimers.length > 0 ? `, and ${firstTimers.length} came for the first time` : ""
  const see = next ? ` See you again on ${list(whenShort(next.day), timeShort(next.startTime))}!` : " See you again soon!"
  return `Thank you to everyone who came ${whenWas(day, today)}! There were ${people} of us${isNew}.${see}`
}

/** For the leaders' own chat: first names of who was new, so someone says hello. */
export function recapForLeaders(numbers: RecapNumbers): string {
  const { attended, headcount, firstTimers } = numbers
  const lines = [recapForGroup(numbers)]
  if (firstTimers.length > 0) {
    lines.push(`New: ${firstTimers.join(", ")}. Who can say hello? They're in the app, under Follow-ups.`)
  }
  if (headcount !== null && headcount > attended) {
    lines.push(`Only ${attended} of the ${headcount} in the room are on the list. If you know who else was there, please add them in the app.`)
  }
  return lines.join("\n")
}
