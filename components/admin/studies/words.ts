import type { Study, StudyText } from "@/lib/api-types"
import { newId } from "@/lib/new-id"

/** What the editor holds, one entry for each box. */
export interface Words {
  title: string
  passage: string
  series: string
  /** It isn't one of ours yet, so its name gets typed. */
  newSeries: boolean
  position: string
  bigIdea: string
  opener: string
  /** Each with an id, so that it can be moved without losing the cursor. */
  questions: { id: string; text: string }[]
  liveIt: string
  prayer: string
  memoryVerse: string
  leaderNotes: string
}

export const question = (text = "") => ({ id: newId(), text })

export const toWords = (study: Study | null): Words => ({
  title: study?.title ?? "",
  passage: study?.passage ?? "",
  series: study?.series ?? "",
  newSeries: false,
  position: study?.position ? String(study.position) : "",
  bigIdea: study?.bigIdea ?? "",
  opener: study?.opener ?? "",
  // A few empty ones show what goes there.
  questions: study ? study.questions.map(question) : [question(), question(), question()],
  liveIt: study?.liveIt ?? "",
  prayer: study?.prayer ?? "",
  memoryVerse: study?.memoryVerse ?? "",
  leaderNotes: study?.leaderNotes ?? "",
})

/** The parts of a lesson, as a leader would say them. */
export const PART: Record<keyof StudyText | "position", string> = {
  title: "the title",
  passage: "the passage",
  series: "the series",
  position: "its place in the series",
  bigIdea: "the big idea",
  opener: "the first question",
  questions: "the questions",
  liveIt: "\"Live it\"",
  prayer: "the prayer",
  memoryVerse: "the memory verse",
  leaderNotes: "the notes",
}
export type Part = keyof typeof PART
type Sent = Record<Part, string | string[] | number | null>

/** What the server is sent, or would be. */
export function toSend(words: Words): Sent {
  const series = words.series.trim()
  return {
    title: words.title.trim(),
    passage: words.passage.trim(),
    series,
    position: series && words.position ? Number(words.position) : null,
    bigIdea: words.bigIdea.trim(),
    opener: words.opener.trim(),
    questions: words.questions.map(({ text }) => text.trim()).filter(Boolean),
    liveIt: words.liveIt.trim(),
    prayer: words.prayer.trim(),
    memoryVerse: words.memoryVerse.trim(),
    leaderNotes: words.leaderNotes.trim(),
  }
}

/** Which parts differ between two versions of a lesson. */
export function differences(one: Sent, other: Sent): Part[] {
  return (Object.keys(PART) as Part[]).filter((part) => JSON.stringify(one[part]) !== JSON.stringify(other[part]))
}

/**
 * Six questions pasted from a document are six questions, without the numbers or
 * bullets they had there. Enter is a line too, so it starts the next one.
 */
export function splitQuestions(text: string): string[] {
  const lines = text.split(/\r?\n/).map((line) => line.trim())
  const filled = lines.filter(Boolean)
  if (filled.length > 1) return filled.map((line) => line.replace(/^(?:\d{1,2}[.)]|[-*•])\s+/, ""))
  if (filled.length === 0) return [""]
  return lines[0] ? [filled[0], ""] : ["", filled[0]]
}

// ---- Kept on this phone ----------------------------------------------------------

/** A lesson somebody is in the middle of writing. */
export interface Kept {
  /** The lesson's own, made with the form for a new one: a second try after a lost reply is the same lesson. */
  id: string
  /** The version it was opened from. */
  updatedAt: string | null
  before: Words
  now: Words
  at: string
}

/*
 * In localStorage, unlike what members type about themselves: it has nothing
 * about anybody in it, and an hour of writing should survive a closed tab.
 */
const KEY = "ctj-lesson-"

export function readKept(which: string): Kept | null {
  try {
    return JSON.parse(window.localStorage.getItem(KEY + which) ?? "null") as Kept | null
  } catch {
    return null
  }
}

export function keep(which: string, kept: Kept) {
  try {
    window.localStorage.setItem(KEY + which, JSON.stringify(kept))
  } catch {
    // Private mode, or no room. The form still works.
  }
}

export function letGo(which: string) {
  try {
    window.localStorage.removeItem(KEY + which)
  } catch {
    // As above.
  }
}
