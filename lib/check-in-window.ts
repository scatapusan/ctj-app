import { addDays, manilaClock, manilaDay } from "@/lib/manila"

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

/** The first ones arrive about this long before it starts. */
const DOORS_OPEN_MINUTES = 60
const minutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))

/**
 * From when on people are at the door: '14:00' for something at 3 PM. Null when
 * that's now, or when nobody knows. "Coming? Tell us here" was sent days ago,
 * and until then whoever taps it is still at home. Asked if they're here, they'd
 * say yes, and be on the list as having come.
 */
export function doorsOpenLater(eventDay: string, startTime: string | null, now = new Date()): string | null {
  if (!startTime || eventDay.slice(0, 10) !== manilaDay(now)) return null
  const from = minutes(startTime) - DOORS_OPEN_MINUTES
  if (minutes(manilaClock(now)) >= from) return null
  return [Math.floor(from / 60), from % 60].map((n) => String(n).padStart(2, "0")).join(":")
}

export function checkInWindow(eventDay: string, today: string = manilaDay()): CheckInWindow {
  const day = eventDay.slice(0, 10)
  if (today < day) return "upcoming"
  return today <= addDays(day, GRACE_DAYS) ? "open" : "over"
}
