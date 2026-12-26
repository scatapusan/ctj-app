import type { SupabaseClient } from "@supabase/supabase-js"
import type { Study, StudyBrief, StudyRow, StudyText } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { fold } from "@/lib/search"
import { SERIES_ABOUT } from "@/lib/studies/starters"

/** Our own library of lessons, as the database keeps it. Server only. */

export interface StudyRecord {
  id: string
  slug: string
  title: string
  passage: string
  series: string | null
  position: number | null
  big_idea: string | null
  opener: string | null
  questions: string[] | null
  live_it: string | null
  prayer: string | null
  memory_verse: string | null
  leader_notes: string | null
  starter: string | null
  is_published: boolean
  featured_at: string | null
  created_at: string
  updated_at: string
}

export interface Library {
  /** False until the discipleship and Bible study update is applied. */
  enabled: boolean
  /** Series together, each in its own order. Drafts too. */
  studies: Study[]
  /** The published one a leader chose last. */
  thisWeekId: string | null
}

export const toStudy = (row: StudyRecord): Study => ({
  id: row.id,
  slug: row.slug,
  title: row.title,
  passage: row.passage,
  series: row.series,
  position: row.position,
  bigIdea: row.big_idea,
  opener: row.opener,
  questions: row.questions ?? [],
  liveIt: row.live_it,
  prayer: row.prayer,
  memoryVerse: row.memory_verse,
  leaderNotes: row.leader_notes,
  starter: row.starter,
  published: row.is_published,
  updatedAt: row.updated_at,
})

/** The same words, under the names the database uses. */
export const toColumns = (text: Partial<StudyText & Pick<Study, "position">>) =>
  Object.fromEntries(
    Object.entries({
      title: text.title,
      passage: text.passage,
      series: text.series,
      position: text.position,
      big_idea: text.bigIdea,
      opener: text.opener,
      questions: text.questions,
      live_it: text.liveIt,
      prayer: text.prayer,
      memory_verse: text.memoryVerse,
      leader_notes: text.leaderNotes,
    }).filter(([, value]) => value !== undefined),
  )

export const toBrief = ({ id, slug, title, passage, series, bigIdea }: Study): StudyBrief => ({ id, slug, title, passage, series, bigIdea })

export const toRow = (study: Study): StudyRow => ({
  ...toBrief(study),
  position: study.position,
  starter: study.starter,
  published: study.published,
})

const KNOWN = Object.keys(SERIES_ABOUT)

/** The ready-made series first, in their order, then our own by name, then lessons that stand alone. */
function bySeries(a: Study, b: Study): number {
  const rank = ({ series }: Study) => (series === null ? KNOWN.length + 1 : KNOWN.includes(series) ? KNOWN.indexOf(series) : KNOWN.length)
  return (
    rank(a) - rank(b) ||
    (a.series ?? "").localeCompare(b.series ?? "") ||
    (a.position ?? Infinity) - (b.position ?? Infinity) ||
    a.title.localeCompare(b.title)
  )
}

export async function loadLibrary(supabase: SupabaseClient): Promise<Library> {
  const { data, error } = await supabase.from("studies").select("*").limit(1000).returns<StudyRecord[]>()
  if (isMissing(error)) return { enabled: false, studies: [], thisWeekId: null }
  if (error) throw new Error(error.message)
  const [thisWeek] = data
    .filter((row) => row.is_published && row.featured_at)
    .sort((a, b) => b.featured_at!.localeCompare(a.featured_at!))
  return { enabled: true, studies: data.map(toStudy).sort(bySeries), thisWeekId: thisWeek?.id ?? null }
}

/** Who would miss a lesson: the Lifelines that chose it, and the events still to come that use it. */
export interface LessonUse {
  lifelines: string[]
  events: { name: string; day: string }[]
}

export async function whoUses(supabase: SupabaseClient, id: string): Promise<LessonUse> {
  const [lifelines, events] = await Promise.all([
    supabase.from("lifelines").select("name").eq("study_id", id).eq("is_active", true).order("name").returns<{ name: string }[]>(),
    supabase
      .from("events")
      .select("name, event_date")
      .eq("study_id", id)
      .gte("event_date", manilaDay())
      .order("event_date")
      .returns<{ name: string; event_date: string }[]>(),
  ])
  if (lifelines.error) throw new Error(lifelines.error.message)
  if (events.error) throw new Error(events.error.message)
  return {
    lifelines: lifelines.data.map(({ name }) => name),
    events: events.data.map(({ name, event_date }) => ({ name, day: event_date })),
  }
}

/** 'Talking with God' becomes 'talking-with-god', in the address people share. */
export function slugFor(title: string): string {
  const slug = fold(title.replace(/['’]/g, "")).replace(/ /g, "-").slice(0, 60).replace(/-+$/, "")
  return slug || "lesson"
}

/** /study/plans is where the reading plans are. */
const NOT_FOR_LESSONS = ["plans"]

/** An address nobody has yet: 'the-vine', or 'the-vine-2' for a second lesson with that title. */
export function freeSlug(wanted: string, taken: string[]): string {
  const used = new Set([...taken, ...NOT_FOR_LESSONS])
  let slug = wanted
  for (let n = 2; used.has(slug); n++) slug = `${wanted}-${n}`
  return slug
}
