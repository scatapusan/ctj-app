import type { StudyBrief } from "@/lib/api-types"

/** The order of lessons in their series. Safe on both sides. */

type InSeries = Pick<StudyBrief, "id" | "series">

/** 'I am, lesson 6'. Null for a lesson that stands alone. */
export const placeInSeries = ({ series, position }: { series: string | null; position: number | null }) =>
  series && (position ? `${series}, lesson ${position}` : series)

/** Lessons as the library lists them, cut into their series. Those that stand alone come last, together. */
export function inSeries<T extends Pick<StudyBrief, "series">>(lessons: T[]): { series: string | null; lessons: T[] }[] {
  const groups: { series: string | null; lessons: T[] }[] = []
  for (const lesson of lessons) {
    if (groups.at(-1)?.series === lesson.series) groups.at(-1)!.lessons.push(lesson)
    else groups.push({ series: lesson.series, lessons: [lesson] })
  }
  return groups
}

/** The one after this in its series. Null at the end of it, and for a lesson that stands alone. */
export function nextInSeries<T extends InSeries>(lessons: T[], lesson: InSeries): T | null {
  if (!lesson.series) return null
  const series = lessons.filter((one) => one.series === lesson.series)
  return series[series.findIndex((one) => one.id === lesson.id) + 1] ?? null
}
