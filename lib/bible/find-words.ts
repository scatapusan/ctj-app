import type { Book } from "@/lib/bible/books"
import { helpFor, type Help } from "@/lib/bible/hurts"
import { searchBible, type Results } from "@/lib/bible/search"
import { soundsOld, wordForWord, type InOtherWords } from "@/lib/bible/word-for-word"

export interface FoundWords {
  /** In our first Bible. */
  results: Results
  /** Word for word in the others, when the first one has other words for it. */
  inOthers: InOtherWords[]
  /** Whether it sounds like something that hurts, and where the help goes. */
  help: Help
}

/** What somebody's words find in our Bibles. For the name of a book, only the first one has to look. Server only: it reads all of them. */
export async function findWords(q: string, part?: Book["part"], isABook = false): Promise<FoundWords> {
  const first = await searchBible(q, part)
  if (isABook) return { results: first, inOthers: [], help: null }
  const inOthers = part || first.topic || (first.asTyped && !soundsOld(q)) ? [] : await wordForWord(q)
  if (inOthers.length === 0) return { results: first, inOthers, help: helpFor(q, first) }

  let help = helpFor(q, first)
  if (help) {
    // It's a verse, after all. If that verse is "take away my life", the help stands beside it.
    const ofAVerse = helpFor(q, { ...first, asTyped: true })
    help = help === "first" && ofAVerse !== "first" ? "beside" : ofAVerse
  }
  // What only comes close in the first one, or has the same words somewhere in it, would be in the way. So would another word: there's nothing wrong with 'suffereth'.
  const hasIt = first.asTyped && first.byHeart.length === 0
  const results: Results = {
    ...first,
    close: [],
    ...(!hasIt && { verses: [], total: { old: 0, new: 0 } }),
    ...(first.instead && { byHeart: [], instead: undefined }),
  }
  return { results, inOthers, help }
}
