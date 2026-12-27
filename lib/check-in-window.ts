import { addDays, manilaDay } from "@/lib/manila"
import { doorsOpenAt } from "@/lib/on-now"

/**
 * When people can check THEMSELVES in: from the day of the event through the
 * day after (a night that runs late, a lock-in that ends on Sunday morning).
 *
 * The date decides, and not an admin who has to remember to switch last month's
 * event off, or someone arriving in December could check in to September.
 * Leaders are not limited by this: from the console they can mark attendance for
 * any event, any day.
 */
export type CheckInWindow = "upcoming" | "open" | "over"

const GRACE_DAYS = 1

export const isOver = (eventDay: string, today: string = manilaDay()) => today > addDays(eventDay.slice(0, 10), GRACE_DAYS)

export function checkInWindow(event: { day: string; startTime: string | null }, now: Date = new Date()): CheckInWindow {
  // For something at 12:30 AM people are at the door on the evening before.
  const from = manilaDay(doorsOpenAt(event) ?? `${event.day.slice(0, 10)}T12:00:00+08:00`)
  const today = manilaDay(now)
  if (today < from) return "upcoming"
  return isOver(event.day, today) ? "over" : "open"
}
