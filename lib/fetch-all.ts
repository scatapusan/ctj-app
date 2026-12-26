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
  error: { message: string; code?: string } | null
}

export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<PageResult<T>>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1)
    // Throw rather than return what we have: a partial list that looks complete
    // is the exact failure this exists to prevent.
    // With its code, so a caller can tell a table that isn't there yet from a failure.
    if (error) throw Object.assign(new Error(error.message), { code: error.code })
    rows.push(...(data ?? []))
    if ((data ?? []).length < PAGE) return rows
  }
}
