import { addDays, manilaDay } from "@/lib/manila"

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

export function checkInWindow(eventDay: string, today: string = manilaDay()): CheckInWindow {
  const day = eventDay.slice(0, 10)
  if (today < day) return "upcoming"
  return today <= addDays(day, GRACE_DAYS) ? "open" : "over"
}
