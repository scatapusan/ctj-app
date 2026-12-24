import { isDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"

type EventValues = Record<string, unknown>

/** Check and tidy what a leader typed about an event. */
export function cleanEventInput(
  body: Record<string, unknown>,
  { creating }: { creating: boolean },
): { values: EventValues; problem: string | null } {
  const values: EventValues = {}
  const fail = (problem: string) => ({ values, problem })

  if (body.name !== undefined || creating) {
    const name = typeof body.name === "string" ? body.name.trim() : ""
    if (!name) return fail("Give the event a name.")
    if (name.length > 120) return fail("That name is too long to fit on a poster. Keep it under 120 letters.")
    values.name = name
  }
  if (body.event_date !== undefined || creating) {
    if (!isDay(body.event_date)) return fail("Pick a date.")
    values.event_date = body.event_date
  }
  if (body.description !== undefined) {
    const text = typeof body.description === "string" ? body.description.trim() : ""
    if (text.length > 1000) return fail("That note is too long.")
    values.description = text || null
  }
  if (body.start_time !== undefined) {
    const time = typeof body.start_time === "string" ? body.start_time.trim() : ""
    if (time && !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time)) return fail("Check the start time.")
    values.start_time = time || null
  }
  if (body.location !== undefined) {
    const place = typeof body.location === "string" ? body.location.trim() : ""
    if (place.length > 160) return fail("That place is too long. Keep it under 160 letters.")
    values.location = place || null
  }
  if (typeof body.is_active === "boolean") values.is_active = body.is_active
  if (body.registration_mode === "checkin" || body.registration_mode === "retreat") {
    values.registration_mode = body.registration_mode
  }
  return { values, problem: null }
}

interface WriteResult {
  data: Record<string, unknown> | null
  error: { code?: string; message: string } | null
}

/**
 * Save an event, leaving out the time and place if the database doesn't have
 * those columns yet, so creating an event never depends on a migration.
 */
export async function writeEvent(
  write: (values: EventValues) => PromiseLike<WriteResult>,
  values: EventValues,
): Promise<WriteResult> {
  const first = await write(values)
  if (!isMissing(first.error)) return first
  const { start_time, location, ...known } = values
  void start_time
  void location
  if (Object.keys(known).length === 0) {
    return { data: null, error: { code: "NOT_MIGRATED", message: "time and place are not available yet" } }
  }
  return write(known)
}
