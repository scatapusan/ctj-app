import { manilaDay } from "@/lib/manila"

/** Twelve months ending with this one, oldest first, as 'yyyy-mm'. */
export function lastTwelveMonths(today: string = manilaDay()): string[] {
  const [year, month] = today.split("-").map(Number)
  return Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 12 + i, 1))
    return date.toISOString().slice(0, 7)
  })
}
