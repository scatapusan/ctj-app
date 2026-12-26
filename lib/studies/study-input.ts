import type { Study, StudyText } from "@/lib/api-types"
import { formatRefs } from "@/lib/bible/refs"
import { findPassage, readPassages } from "@/lib/bible/text"

const LIMITS = {
  series: { label: "series name", max: 80 },
  bigIdea: { label: "big idea", max: 400 },
  opener: { label: "first question", max: 500 },
  liveIt: { label: "\"Live it\" part", max: 1500 },
  prayer: { label: "prayer", max: 1500 },
  leaderNotes: { label: "leader's notes", max: 4000 },
} as const

const MAX_QUESTIONS = 20
const MAX_QUESTION = 500
/** The longest psalm has 176 verses. More than this is a reading plan, and a lot to load on a weak signal. */
const MAX_VERSES = 200

const NOT_FOUND = "We couldn't find that passage. Type it like this: John 15:1-8."

/** A passage somebody typed, written our way, with its words. Or what to tell them. */
export async function readTyped(text: string) {
  const read = text.length <= 160 ? await readPassages(text) : null
  if (!read) return { read: null, passage: null, problem: NOT_FOUND }
  const verses = read.flatMap(({ parts }) => parts).reduce((sum, part) => sum + part.verses.length, 0)
  if (verses > MAX_VERSES) return { read: null, passage: null, problem: "That's a lot to read at once. Pick a chapter or two." }
  return { read, passage: formatRefs(read.map(({ ref }) => ref)), problem: null }
}

/** Check and tidy what a leader wrote. Passages come back the way the app writes them, 'jn 15:1-8' as 'John 15:1-8'. */
export async function cleanStudyInput(
  body: Record<string, unknown>,
  { creating }: { creating: boolean },
): Promise<{ values: Partial<StudyText & Pick<Study, "position">>; problem: string | null }> {
  const values: Partial<StudyText & Pick<Study, "position">> = {}
  const fail = (problem: string) => ({ values, problem })
  const read = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "")

  if (body.title !== undefined || creating) {
    const title = read("title")
    if (!title) return fail("Give the lesson a title.")
    if (title.length > 120) return fail("That title is too long. Keep it under 120 letters.")
    values.title = title
  }
  if (body.passage !== undefined || creating) {
    const text = read("passage")
    if (!text) return fail("Add the Bible passage.")
    const { passage, problem } = await readTyped(text)
    if (problem !== null) return fail(problem)
    values.passage = passage
  }
  if (body.memoryVerse !== undefined) {
    const text = read("memoryVerse")
    const verse = text && text.length <= 60 ? await findPassage(text) : null
    if (text && (!verse || verse.includes(";"))) return fail("We couldn't find that memory verse. Type it like this: John 15:5.")
    values.memoryVerse = verse
  }
  for (const [key, { label, max }] of Object.entries(LIMITS) as [keyof typeof LIMITS, { label: string; max: number }][]) {
    if (body[key] === undefined) continue
    const text = read(key)
    if (text.length > max) return fail(`The ${label} is too long. Please shorten it.`)
    values[key] = text || null
  }
  if (body.position !== undefined) {
    const { position } = body
    if (position !== null && !(Number.isInteger(position) && Number(position) >= 1 && Number(position) <= 999)) {
      return fail("The place in the series is a number, such as 3.")
    }
    values.position = position as number | null
  }
  // A lesson that stands alone has no place in anything.
  if (values.series === null) values.position = null
  if (body.questions !== undefined) {
    const questions = (Array.isArray(body.questions) ? body.questions : [])
      .map((question) => (typeof question === "string" ? question.trim() : ""))
      .filter(Boolean)
    if (questions.length > MAX_QUESTIONS) return fail(`That's a lot of questions. Keep the best ${MAX_QUESTIONS}.`)
    if (questions.some((question) => question.length > MAX_QUESTION)) return fail("One of the questions is too long. Please shorten it.")
    values.questions = questions
  }
  return { values, problem: null }
}
