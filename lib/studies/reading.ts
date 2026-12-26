import type { StudyText } from "@/lib/api-types"
import type { Ref } from "@/lib/bible/refs"
import { asQuote, readPassages, type ChapterText } from "@/lib/bible/text"

/** What a lesson reads, with the words. */
export interface Reading {
  /** One for each stretch: 'Proverbs 13:20; 17:17' has two. */
  passages: { ref: Ref; parts: ChapterText[] }[]
  memoryVerse: { verse: string; text: string } | null
}

/** Server only, like the Bible text itself. */
export async function readLesson({ passage, memoryVerse }: Pick<StudyText, "passage" | "memoryVerse">): Promise<Reading> {
  const [passages, verse] = await Promise.all([readPassages(passage), memoryVerse ? readPassages(memoryVerse) : null])
  return {
    // Every way to save a lesson checks its passage first, so this only fails for one that was changed in the database by hand.
    passages: passages ?? [],
    memoryVerse: verse && { verse: memoryVerse!, text: asQuote(verse.flatMap(({ parts }) => parts)) },
  }
}
