import { manilaClock, manilaDay } from "@/lib/manila"

interface EventRow {
  name: string
  event_date: string
  is_active?: boolean
  registration_mode?: string | null
  start_time?: string | null
}

export interface NextFellowship {
  name: string
  day: string
  startTime: string | null
}

/**
 * The next fellowship, for "see you again on ...".
 *
 * Fellowships only: a retreat isn't for everybody, and a parent told "our next
 * fellowship" about one would be told wrong. Today's still counts until it
 * starts. `after` skips an event and everything before it.
 */
export function nextFellowship(events: EventRow[], { after, now = new Date() }: { after?: string; now?: Date } = {}): NextFellowship | null {
  const today = manilaDay(now)
  const [next] = events
    .filter((event) => {
      if (event.registration_mode === "retreat" || event.is_active === false) return false
      const day = event.event_date.slice(0, 10)
      if (after && day <= after) return false
      // With no time on file, an afternoon one is the likeliest.
      return day > today || (day === today && manilaClock(now) < (event.start_time ?? "15:00"))
    })
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time ?? "").localeCompare(b.start_time ?? ""))
  return next ? { name: next.name, day: next.event_date.slice(0, 10), startTime: next.start_time ?? null } : null
}
