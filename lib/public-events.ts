import { createRouteHandlerClient } from "@/lib/supabase-server"
import { addDays, manilaDay } from "@/lib/manila"
import { checkInWindow, type CheckInWindow } from "@/lib/check-in-window"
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
}

type EventRow = Record<string, unknown>

function toPublicEvent(row: EventRow, today: string): PublicEvent {
  const day = String(row.event_date).slice(0, 10)
  return {
    id: String(row.id),
    name: String(row.name),
    day,
    startTime: typeof row.start_time === "string" ? row.start_time : null,
    location: typeof row.location === "string" ? row.location : null,
    mode: row.registration_mode === "retreat" ? "retreat" : "checkin",
    window: checkInWindow(day, today),
  }
}

/**
 * What's on now and what's coming, soonest first. Null when it couldn't be
 * loaded, which is not the same as nothing being on: telling a room full of
 * people "no event today" because of a hiccup would send them away.
 */
export async function getPublicEvents(today: string = manilaDay()): Promise<PublicEvent[] | null> {
  try {
    const { data, error } = await createRouteHandlerClient()
      .from("events")
      // "*" so that a column added by a newer migration is simply missing
      // before it is applied, instead of failing the whole query.
      .select("*")
      .eq("is_active", true)
      .gte("event_date", addDays(today, -1))
      .order("event_date", { ascending: true })
      .limit(12)
    if (error) {
      console.error("public events error:", error.message)
      return null
    }
    return (data as EventRow[]).map((row) => toPublicEvent(row, today))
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
export async function getPublicEvent(id: string, today: string = manilaDay()): Promise<PublicEvent | null | undefined> {
  if (!isUuid(id)) return null
  try {
    const { data, error } = await createRouteHandlerClient()
      .from("events")
      .select("*")
      .eq("id", id)
      .eq("is_active", true)
      .maybeSingle()
    if (error) {
      console.error("public event error:", error.message)
      return undefined
    }
    return data ? toPublicEvent(data as EventRow, today) : null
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
