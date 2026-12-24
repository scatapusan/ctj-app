import type { ConsoleEvent } from "@/lib/api-types"
import { addDays, fullDay, lastSundayOfMonth, parseDay, relativeDay, weekday } from "@/lib/manila"

/** 'Sunday, Jan 31, 2027' */
export const dayWithWeekday = (day: string) => `${weekday(day)}, ${fullDay(day)}`

/** 'Today', 'In 5 days', '3 weeks ago', to stand on its own line. */
export const howFar = (day: string, today: string) => relativeDay(day, today).replace(/^in/, "In")

/** The page people open for this event. A retreat has its own form. */
export const publicPath = (event: Pick<ConsoleEvent, "id" | "mode">) =>
  `${event.mode === "retreat" ? "/retreat" : "/attend"}?event=${event.id}`

/**
 * Who came and who only signed up, in words, one phrase each. Two numbers on
 * purpose: added together they say people came who never did.
 */
export function countPhrases(event: Pick<ConsoleEvent, "phase" | "mode" | "attended" | "registered">): string[] {
  const { phase, mode, attended, registered } = event
  const phrases: string[] = []
  if (attended > 0) phrases.push(phase === "past" ? `${attended} came` : `${attended} here`)
  if (registered > 0) {
    phrases.push(
      mode === "retreat"
        ? `${registered} signed up${phase === "past" ? ", not marked" : phase === "today" ? ", not here yet" : ""}`
        : `${registered} ${phase === "today" ? "more " : ""}said they're coming`,
    )
  }
  if (phrases.length === 0 && phase !== "upcoming") phrases.push(phase === "today" ? "Nobody in yet" : "Nobody on the list")
  return phrases
}

/** Why this leader can't change this event, or null when they can. The server has the same rule. */
export function whyLocked(event: Pick<ConsoleEvent, "mode" | "day">, isAdmin: boolean, today: string): string | null {
  if (isAdmin) return null
  if (event.mode === "retreat") return "Only an admin can change a retreat."
  if (event.day < addDays(today, -14)) return "Only an admin can change an event from more than two weeks ago."
  return null
}

/**
 * The fellowship to copy: the latest one that was held, tonight's included.
 * Expects newest first. Old events were often switched off after the day, so
 * only one that is hidden AND empty is taken for cancelled.
 */
export const lastFellowship = (events: ConsoleEvent[]) =>
  events.find((event) => event.mode === "checkin" && event.phase !== "upcoming" && (event.visible || event.attended > 0)) ?? null

/**
 * When the next fellowship probably is: the last Sunday of this month, or of the
 * next month that still has one ahead. A Sunday that already has an event is
 * skipped, so setting two months in a row doesn't suggest the same day twice.
 */
export function suggestDay(today: string, events: Pick<ConsoleEvent, "day">[]): string {
  const now = parseDay(today)!
  const taken = new Set(events.map((event) => event.day))
  for (let ahead = 0; ahead < 12; ahead++) {
    const day = lastSundayOfMonth(now.getUTCFullYear(), now.getUTCMonth() + ahead)
    if (day >= today && !taken.has(day)) return day
  }
  return today
}

const MONTH_NAMES = [
  "January February March April May June July August September October November December",
  "Enero Pebrero Marso Abril Mayo Hunyo Hulyo Agosto Setyembre Oktubre Nobyembre Disyembre",
  "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec",
].map((names) => names.split(" "))

/** 'November Fellowship 2026' becomes 'January Fellowship 2027' for a day in January. */
export function nameForDay(name: string, day: string): string {
  const date = parseDay(day)
  if (!date) return name
  return name
    .replace(/\b20\d\d\b/g, String(date.getUTCFullYear()))
    .replace(/\p{L}+/gu, (word) => {
      // A small 'may' is a Filipino word, not a month.
      if (word[0] === word[0].toLowerCase()) return word
      const months = MONTH_NAMES.find((names) => names.some((month) => month.toLowerCase() === word.toLowerCase()))
      if (!months) return word
      const month = months[date.getUTCMonth()]
      return word === word.toUpperCase() ? month.toUpperCase() : month
    })
}

/** A file name every phone accepts, from whatever the event is called. Some drop the whole name over an 'ñ'. */
export const fileNameFor = (name: string) =>
  name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 60) || "Event"
