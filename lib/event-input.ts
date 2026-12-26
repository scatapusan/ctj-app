import { isDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { readTyped } from "@/lib/studies/study-input"
import { isUuid } from "@/lib/validate"

type EventValues = Record<string, unknown>

/** Check and tidy what a leader typed about an event. */
export async function cleanEventInput(
  body: Record<string, unknown>,
  { creating }: { creating: boolean },
): Promise<{ values: EventValues; problem: string | null }> {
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
  if (body.study_id !== undefined) {
    if (body.study_id !== null && !isUuid(body.study_id)) return fail("Pick the lesson again.")
    values.study_id = body.study_id
  }
  if (body.passage !== undefined) {
    const typed = typeof body.passage === "string" ? body.passage.trim() : ""
    // It goes on the front page, so 'jn 15:1-8' is saved as 'John 15:1-8'.
    const { passage, problem } = typed ? await readTyped(typed) : { passage: null, problem: null }
    if (problem !== null) return fail(problem)
    values.passage = passage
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

/** The lesson was deleted between picking it and saving. */
export const isLessonGone = (error: { code?: string } | null) => error?.code === "23503"
export const LESSON_GONE = "That lesson was deleted. Pick another one."

/** What a newer migration adds, the newest first. */
const ADDED_LATER = [
  ["study_id", "passage"],
  ["start_time", "location"],
]

/**
 * Save an event, leaving out what the database doesn't have columns for yet, so
 * creating one never depends on a migration.
 */
export async function writeEvent(
  write: (values: EventValues) => PromiseLike<WriteResult>,
  values: EventValues,
): Promise<WriteResult> {
  let result = await write(values)
  let known = values
  for (const added of ADDED_LATER) {
    if (!isMissing(result.error)) return result
    const left = Object.fromEntries(Object.entries(known).filter(([name]) => !added.includes(name)))
    if (Object.keys(left).length === Object.keys(known).length) continue
    if (Object.keys(left).length === 0) return { data: null, error: { code: "NOT_MIGRATED", message: "those columns are not there yet" } }
    known = left
    result = await write(known)
  }
  return result
}
