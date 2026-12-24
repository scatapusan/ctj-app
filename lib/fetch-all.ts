/**
 * Read every row, not just the first thousand.
 *
 * Supabase returns at most 1000 rows per request and says nothing when it cuts
 * a result short. That is how the Google Sheets sync could have cleared the
 * Attendance tab and written back only part of it. Pass a query that takes a
 * range, ordered by something unique so pages never overlap:
 *
 *   const rows = await fetchAll((from, to) =>
 *     supabase.from("attendance").select("id, event_id").order("id").range(from, to))
 */
const PAGE = 1000

interface PageResult<T> {
  data: T[] | null
  error: { message: string } | null
}

export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    // Throw rather than return what we have: a partial list that looks complete
    // is the exact failure this exists to prevent.
    if (error) throw new Error(error.message)
    rows.push(...(data ?? []))
    if ((data ?? []).length < PAGE) return rows
  }
}

/** Split a long id list so an `.in()` filter never outgrows a URL. */
export function chunk<T>(items: T[], size = 150): T[][] {
  const chunks: T[][] = []
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size))
  return chunks
}
