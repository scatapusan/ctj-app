/**
 * Telling "the migration hasn't been applied yet" apart from a real failure, so
 * a feature can stay quietly switched off until its table exists and then come
 * on by itself.
 */
interface DbError {
  code?: string
  message?: string
}

const MISSING = new Set([
  "42P01", // relation does not exist
  "42703", // column does not exist
  "42883", // function does not exist
  "PGRST202", // function not in the API's schema cache
  "PGRST204", // column not in the schema cache (on write)
  "PGRST205", // table not in the schema cache
])

export function isMissing(error: DbError | null | undefined): boolean {
  return Boolean(error?.code && MISSING.has(error.code))
}

/** The third update has changed since it was first there to run. The number is at the end of its file. */
export const DISCIPLESHIP_VERSION = 2
