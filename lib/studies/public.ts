import { cache } from "react"
import type { Study, StudyBrief } from "@/lib/api-types"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { loadLibrary } from "@/lib/studies/library"
import { nextInSeries } from "@/lib/studies/series"

export interface PublicLessons {
  /** Published ones only: series together, each in its own order. */
  lessons: Study[]
  thisWeek: Study | null
}

/**
 * The lessons anyone may read. None when nobody has added any, or the update
 * hasn't run. Null when we couldn't look, which isn't the same thing.
 */
export const getLessons = cache(async (): Promise<PublicLessons | null> => {
  try {
    const { studies, thisWeekId } = await loadLibrary(createRouteHandlerClient())
    const lessons = studies.filter((study) => study.published)
    return { lessons, thisWeek: lessons.find((study) => study.id === thisWeekId) ?? null }
  } catch (error) {
    console.error("lessons failed:", error)
    return null
  }
})

/**
 * Only the lesson the leaders chose last, for the front page: every phone in the
 * hall opens that one, and the whole library is a lot to read for one title.
 * Null when there is none, and when we couldn't look.
 */
export async function getThisWeek(): Promise<StudyBrief | null> {
  const { data, error } = await createRouteHandlerClient()
    .from("studies")
    .select("id, slug, title, passage, series, big_idea")
    .eq("is_published", true)
    .not("featured_at", "is", null)
    .order("featured_at", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error && !isMissing(error)) console.error("this week's lesson failed:", error.message)
  if (error || !data) return null
  const { big_idea, ...brief } = data
  return { ...brief, bigIdea: big_idea }
}

/** One lesson by its address. `null`: there's no such lesson, or it's a draft. `undefined`: we couldn't look. */
export async function findLesson(slug: string): Promise<{ lesson: Study; thisWeek: boolean; next: Study | null } | null | undefined> {
  const library = await getLessons()
  if (!library) return undefined
  const lesson = library.lessons.find((one) => one.slug === slug)
  if (!lesson) return null
  return { lesson, thisWeek: lesson.id === library.thisWeek?.id, next: nextInSeries(library.lessons, lesson) }
}
