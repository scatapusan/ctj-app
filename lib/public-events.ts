import { createRouteHandlerClient } from "@/lib/supabase-server"
import { lookUpHref, parseRefs } from "@/lib/bible/refs"
import { addDays, manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { checkInWindow, type CheckInWindow } from "@/lib/check-in-window"
import { doorsOpenAt } from "@/lib/on-now"
import { lessonPath } from "@/lib/studies/texts"
import { isUuid } from "@/lib/validate"
import type { RegistrationMode } from "@/lib/types"

/**
 * Events as the public may see them. Built on the server, so the phone doesn't
 * have to download a database client just to learn what's on tonight.
 *
 * `description` is left out on purpose: the RLS lockdown treats it as an
 * internal note, and leaders may have written in it on that understanding.
 */
export interface PublicEvent {
  id: string
  name: string
  day: string
  /** 'HH:MM:SS', or null when not set (or not migrated yet). */
  startTime: string | null
  location: string | null
  mode: RegistrationMode
  window: CheckInWindow
  /** The window is open, but people are only at the door from this moment on. Until then, whoever looks may still be at home. */
  doorsOpen?: number | null
  /** A leader has closed the door. Its own link still checks people in. */
  closed?: boolean
  study: EventStudy | null
}

/** What we're studying that day: a lesson that's on the Study page, or only a passage. */
export interface EventStudy {
  /** The lesson's. Null for a passage by itself. */
  slug: string | null
  /** 'John 15:1-8' */
  passage: string
  /** The lesson, or else the chapter. Made here, so that phones don't need the list of Bible books. */
  href: string
}

type EventRow = Record<string, unknown>
type Lessons = Map<string, { slug: string; passage: string }>

/**
 * The published lessons, for the events that point at one. All of them, there are
 * a few dozen: that way they're asked for together with the events. One after the
 * other would be a second wait, for a hall full of people who want to check in.
 */
async function publishedLessons(): Promise<Lessons> {
  const { data, error } = await createRouteHandlerClient()
    .from("studies")
    .select("id, slug, passage")
    .eq("is_published", true)
    .returns<{ id: string; slug: string; passage: string }[]>()
  // The event matters more than what we'll read at it.
  if (error && !isMissing(error)) console.error("event lessons error:", error.message)
  return new Map((data ?? []).map(({ id, ...lesson }) => [id, lesson]))
}

function studyOf(row: EventRow, lessons: Lessons): EventStudy | null {
  const lesson = lessons.get(String(row.study_id))
  if (lesson) return { ...lesson, href: lessonPath(lesson.slug) }
  // A draft's passage is no secret. Its lesson isn't ready to be opened.
  const refs = typeof row.passage === "string" ? parseRefs(row.passage) : null
  return refs && { slug: null, passage: String(row.passage), href: lookUpHref(refs) }
}

function toPublicEvent(row: EventRow, now: Date, lessons: Lessons): PublicEvent {
  const day = String(row.event_date).slice(0, 10)
  const startTime = typeof row.start_time === "string" ? row.start_time : null
  const window = checkInWindow({ day, startTime }, now)
  const doors = doorsOpenAt({ day, startTime })
  return {
    id: String(row.id),
    name: String(row.name),
    day,
    startTime,
    location: typeof row.location === "string" ? row.location : null,
    mode: row.registration_mode === "retreat" ? "retreat" : "checkin",
    window,
    doorsOpen: window === "open" && doors && doors > now ? doors.getTime() : null,
    closed: Boolean(row.door_closed_at),
    study: studyOf(row, lessons),
  }
}

/**
 * What's on now and what's coming, soonest first. Null when it couldn't be
 * loaded, which is not the same as nothing being on: telling a room full of
 * people "no event today" because of a hiccup would send them away.
 */
export async function getPublicEvents(now: Date = new Date()): Promise<PublicEvent[] | null> {
  try {
    const [{ data, error }, lessons] = await Promise.all([
      createRouteHandlerClient()
        .from("events")
        // "*" so that a column added by a newer migration is simply missing
        // before it is applied, instead of failing the whole query.
        .select("*")
        .eq("is_active", true)
        .gte("event_date", addDays(manilaDay(now), -1))
        .order("event_date", { ascending: true })
        .limit(12),
      publishedLessons(),
    ])
    if (error) {
      console.error("public events error:", error.message)
      return null
    }
    return (data as EventRow[])
      .map((row) => toPublicEvent(row, now, lessons))
      .sort((a, b) => a.day.localeCompare(b.day) || (a.startTime ?? "").localeCompare(b.startTime ?? ""))
  } catch (error) {
    console.error("public events failed:", error)
    return null
  }
}

/**
 * One event the public may see, whatever its date.
 *
 * `null`: there's no such event, or it's hidden. `undefined`: we couldn't look.
 * Those two mustn't read the same, or one missed answer tells a queue that the
 * event doesn't exist and sends them back to the QR code.
 */
export async function getPublicEvent(id: string, now: Date = new Date()): Promise<PublicEvent | null | undefined> {
  if (!isUuid(id)) return null
  try {
    const [{ data, error }, lessons] = await Promise.all([
      createRouteHandlerClient().from("events").select("*").eq("id", id).eq("is_active", true).maybeSingle(),
      publishedLessons(),
    ])
    if (error) {
      console.error("public event error:", error.message)
      return undefined
    }
    return data ? toPublicEvent(data as EventRow, now, lessons) : null
  } catch (error) {
    console.error("public event failed:", error)
    return undefined
  }
}

/**
 * How many have said they're coming, once that's an invitation in itself.
 * "2 people are coming" only tells people that nobody is.
 */
export async function howManyGoing(eventId: string): Promise<number | null> {
  try {
    const { count } = await createRouteHandlerClient()
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("event_id", eventId)
      .eq("status", "registered")
    return count && count >= 5 ? count : null
  } catch (error) {
    console.error("going count failed:", error)
    return null
  }
}
