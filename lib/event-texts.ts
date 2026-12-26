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

const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ")

/** 'Sunday, Jan 24'. No year: these are always about the next few weeks. */
export const whenShort = (day: string) => `${weekday(day)}, ${shortDay(day, day)}`

/** 'Sunday, January 24' for a letter to parents. */
export function whenLong(day: string): string {
  const date = parseDay(day)
  return date ? `${weekday(day)}, ${monthName(day)} ${date.getUTCDate()}` : day
}

/** '2 PM', or '2:30 PM' when it isn't on the hour. */
export const timeShort = (time: string | null) => startTimeLabel(time).replace(":00", "")

/** When the next one is, to go after "Our next fellowship is": 'today at 3 PM', or 'on Sunday, Jan 24, 3 PM'. */
export function whenNext({ day, startTime }: { day: string; startTime: string | null }, today: string, date = whenShort): string {
  const time = timeShort(startTime)
  if (day === today) return time ? `today at ${time}` : "today"
  return `on ${list(date(day), time)}`
}

/** 'Today', 'Tomorrow', 'In 5 days', 'Yesterday'. Longer ago than that, the date says more. */
export const howSoon = (day: string, today: string) => (daysBetween(today, day) < -1 ? shortDay(day, today) : howFar(day, today))

/** Goes before the passage: 'We'll be in John 15:1-11', and on the day 'Today we're in John 15:1-11'. */
export function weAreIn(day: string, today: string): string {
  if (day > today) return "We'll be in"
  // A night that runs past midnight isn't "today" anymore.
  return day === today ? "Today we're in" : "We're in"
}

/** For the group chat. */
export function inviteForGroup(event: EventForText, link: string, today = manilaDay()): string {
  const details = list(whenShort(event.day), timeShort(event.startTime), event.location)
  if (event.mode === "retreat") return `Join us for ${event.name}! ${details}. Sign up here so we can count you in: ${link}`
  // On the day itself the link opens the check-in, so nobody is asked to tap it from home.
  const why = event.day > today ? "Coming? Tell us here" : "Details here"
  return `See you at ${event.name}! ${details}. Bring the friend you've been meaning to invite. ${why}: ${link}`
}

/** From one young person to a friend. The group chat's "bring a friend" would be about them. */
export function inviteForFriend(event: EventForText, link: string): string {
  const details = list(whenShort(event.day), timeShort(event.startTime), event.location)
  return event.mode === "retreat"
    ? `Hi! Want to join me at ${event.name}? It's on ${details}. Sign up here: ${link}`
    : `Hi! Want to come with me to ${event.name}? It's on ${details}. No need to sign up, just come. Details here: ${link}`
}

const ANY_QUESTIONS = "If you have any questions, please message me po. Thank you!"

/** For a parent or guardian, so more formal, and it says who to ask. */
export function inviteForParents(event: EventForText, link: string): string {
  const when = list(whenLong(event.day), startTimeLabel(event.startTime))
  const where = event.location ? `, at ${event.location}` : ""
  const invite = `Good day po! We'd like to invite your child to ${event.name} with CTJCC Marikina Youth and Young Adults on ${when}${where}.`
  if (event.mode !== "retreat") return `${invite} ${ANY_QUESTIONS}`
  // On a line of its own after the link, or it reads as part of it.
  return `${invite} If it's okay with you po, your child can sign up here: ${link}\n${ANY_QUESTIONS}`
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
  const were = people === 1 ? "There was 1 of us" : `There were ${people} of us`
  const isNew = firstTimers.length > 0 ? `, and ${firstTimers.length} came for the first time` : ""
  const see = next ? ` See you again ${whenNext(next, today)}!` : " See you again soon!"
  return `Thank you to everyone who came ${whenWas(day, today)}! ${were}${isNew}.${see}`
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

/** Why a leader is reaching out to someone. 'meet' is a discipler asking for some time this week. */
export type ContactReason = "welcome" | "missed" | "birthday" | "meet"

interface Hello {
  /** Who it's about. */
  name: string
  /** The leader writing it. */
  me: string
  /** When the next fellowship is, from `whenNext`. */
  next: string | null
  /** The retreat they've just been to, when that's what a welcome is about. */
  retreat?: string | null
}

/** To a parent or guardian. For many it's the first thing they hear from the church. */
export function helloToParent(about: ContactReason, { name, me, next, retreat }: Hello): string {
  const hello = `Good day po! This is ${me} from the youth ministry of CTJCC Marikina.`
  if (about === "birthday") return `${hello} Happy birthday to ${name} from all of us at CTJ! God bless po!`
  if (about === "meet") {
    return `${hello} I'd like to meet with ${name} this week to read the Bible and pray together, somewhere with other people around. Is that okay with you po? ${ANY_QUESTIONS}`
  }
  const why =
    about === "welcome"
      ? `${name} joined us at ${retreat ?? "our Youth and Young Adults fellowship"}, and we just wanted to introduce ourselves.`
      : `We've been thinking of ${name}, and we hope all is well.`
  return [hello, why, next && `Our next fellowship is ${next}.`, ANY_QUESTIONS].filter(Boolean).join(" ")
}

/** To someone who is 18 or over, on their own phone. */
export function helloToThem(about: ContactReason, { name, me, next, retreat }: Hello): string {
  if (about === "birthday") {
    return `Happy birthday, ${name}! This is ${me} from CTJ. We're glad you're with us, and we're praying for you today.`
  }
  if (about === "meet") return `Hi ${name}! This is ${me}. How's your week going? Do you have time to meet, so we can read the Bible and pray together?`
  if (about === "welcome") {
    const coming = retreat ? `coming to ${retreat}` : "coming"
    const hello = `Hi ${name}! This is ${me} from CTJ Youth & YA. Thank you for ${coming}, we're so glad you were with us! What did you think?`
    return next ? `${hello} ${retreat ? "Our next fellowship" : "The next one"} is ${next}. Hope to see you there!` : hello
  }
  const hello = `Hi ${name}! This is ${me} from CTJ. We were thinking of you. How have you been? No pressure, we'd just love to hear how you're doing.`
  return next ? `${hello} We're having another fellowship ${next}.` : hello
}
