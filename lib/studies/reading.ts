import type { StudyText } from "@/lib/api-types"
import type { Ref } from "@/lib/bible/refs"
import { asQuote, readPassages, type ChapterText } from "@/lib/bible/text"
import { TAGALOG, type OurVersion } from "@/lib/bible/versions"

export interface InOneBible {
  /** One for each stretch: 'Proverbs 13:20; 17:17' has two. */
  passages: { ref: Ref; parts: ChapterText[] }[]
  memoryVerse: { verse: string; text: string } | null
}

/** What a lesson reads, with the words. */
export interface Reading extends InOneBible {
  /** The same in Tagalog. Not there when that Bible counts these verses another way, as it does at the end of 2 Corinthians. */
  inTagalog?: InOneBible | null
}

async function readIn({ passage, memoryVerse }: Pick<StudyText, "passage" | "memoryVerse">, version?: OurVersion) {
  const [passages, verse] = await Promise.all([readPassages(passage, version), memoryVerse ? readPassages(memoryVerse, version) : null])
  return { passages, memoryVerse: verse && { verse: memoryVerse!, text: asQuote(verse.flatMap(({ parts }) => parts)) } }
}

/** Server only, like the Bible text itself. */
export async function readLesson(lesson: Pick<StudyText, "passage" | "memoryVerse">): Promise<Reading> {
  const [english, tagalog] = await Promise.all([readIn(lesson), readIn(lesson, TAGALOG)])
  return {
    // Every way to save a lesson checks its passage first, so this only fails for one that was changed in the database by hand.
    passages: english.passages ?? [],
    memoryVerse: english.memoryVerse,
    inTagalog: tagalog.passages && { passages: tagalog.passages, memoryVerse: tagalog.memoryVerse },
  }
}
