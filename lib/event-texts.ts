import { daysBetween, filipinoWeekday, manilaDay, parseDay, shortDay, startTimeLabel } from "@/lib/manila"

/**
 * The words leaders paste into Messenger, with the details filled in from the
 * event so nobody posts the wrong date. Whoever sends one can still change it;
 * the app never sends anything itself.
 *
 * A message only says what we know. No time on file, no time in the text.
 */

export interface EventForText {
  name: string
  day: string
  startTime: string | null
  location: string | null
  mode: "checkin" | "retreat"
}

const LONG_MONTHS = [
  "Enero", "Pebrero", "Marso", "Abril", "Mayo", "Hunyo",
  "Hulyo", "Agosto", "Setyembre", "Oktubre", "Nobyembre", "Disyembre",
]

/** 'Linggo, Jan 24'. No year: these are always about the next few weeks. */
export const whenShort = (day: string) => `${filipinoWeekday(day)}, ${shortDay(day, day)}`

/** 'Linggo, Enero 24' for a letter to parents. */
export function whenLong(day: string): string {
  const date = parseDay(day)
  return date ? `${filipinoWeekday(day)}, ${LONG_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}` : day
}

/** '2 PM', or '2:30 PM' when it isn't on the hour. */
export const timeShort = (time: string | null) => startTimeLabel(time).replace(":00", "")

/** How soon, the way people here say it: 'Ngayon na', 'Bukas na', '5 days pa', '3 weeks pa'. */
export function howSoon(day: string, today: string): string {
  const days = daysBetween(today, day)
  if (days === 0) return "Ngayon na"
  if (days === 1) return "Bukas na"
  if (days === -1) return "Kahapon"
  if (days < 0) return `Noong ${shortDay(day, today)}`
  return days < 14 ? `${days} days pa` : `${Math.round(days / 7)} weeks pa`
}

const list = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ")

/** For the group chat. */
export function inviteForGroup(event: EventForText, link: string, today = manilaDay()): string {
  const details = list(whenShort(event.day), timeShort(event.startTime), event.location)
  if (event.mode === "retreat") {
    return `Tara, ${event.name}! ${details}. Mag-sign up na dito para masama ka sa list: ${link}`
  }
  // On the day itself the link opens the check-in, so nobody is asked to tap it from home.
  const why = event.day > today ? "Pupunta ka? I-tap mo na dito" : "Details dito"
  return `Uy, kita-kits sa ${event.name}! ${details}. Isama mo 'yung friend na matagal mo nang gustong isama. ${why}: ${link}`
}

/** For a parent or guardian, so more formal, and it says who to ask. */
export function inviteForParents(event: EventForText, link: string): string {
  const time = startTimeLabel(event.startTime)
  const what =
    event.mode === "retreat"
      ? `Gusto po naming ipaalam ang ${event.name} ng CTJCC Marikina Youth and Young Adults`
      : `Iniimbitahan po namin ang inyong anak sa ${event.name} ng CTJCC Marikina Youth and Young Adults`
  const where = event.location ? ` Gaganapin po ito sa ${event.location}.` : ""
  const signUp = event.mode === "retreat" ? ` Dito po ang sign-up: ${link}.` : ""
  return `Magandang araw po! ${what} sa ${list(whenLong(event.day), time)}.${where}${signUp} Kung may tanong po kayo, i-message n'yo lang po ako.`
}

/** Short enough to put on a story, over the poster. */
export function inviteForStory(event: EventForText): string {
  return [whenShort(event.day), timeShort(event.startTime), event.location, "Kita-kits!"].filter(Boolean).join(". ").replace("!.", "!")
}

/** 'kanina', 'kahapon', 'noong Linggo' or 'noong Nov 22'. */
export function whenWas(day: string, today: string): string {
  const ago = daysBetween(day, today)
  if (ago <= 0) return "kanina"
  if (ago === 1) return "kahapon"
  return `noong ${ago < 7 ? filipinoWeekday(day) : shortDay(day, today)}`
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
  const isNew = firstTimers.length > 0 ? `, at ${firstTimers.length} ang first time` : ""
  const see = next ? ` Kita-kits ulit sa ${list(whenShort(next.day), timeShort(next.startTime))}!` : " Kita-kits ulit!"
  return `Salamat sa lahat ng dumating ${whenWas(day, today)}! ${people} tayo${isNew}.${see}`
}

/** For the leaders' own chat: first names of who was new, so someone says hello. */
export function recapForLeaders(numbers: RecapNumbers): string {
  const { attended, headcount, firstTimers } = numbers
  const lines = [recapForGroup(numbers)]
  if (firstTimers.length > 0) {
    lines.push(`Bago: ${firstTimers.join(", ")}. Sino ang mangungumusta? Nasa app ang list, sa Kumustahin.`)
  }
  if (headcount !== null && headcount > attended) {
    lines.push(`${attended} lang sa ${headcount} ang nasa list. Kung may kilala kayong nandoon, paki-add sa app.`)
  }
  return lines.join("\n")
}
