import type { Book } from "@/lib/bible/books"
import { helpFor, type Help } from "@/lib/bible/hurts"
import { formatRef } from "@/lib/bible/refs"
import { searchBible, type Results } from "@/lib/bible/search"
import { FIRST, type VersionId } from "@/lib/bible/versions"
import { soundsOld, wordForWord, type InOtherWords } from "@/lib/bible/word-for-word"

export interface FoundWords {
  /** In our first Bible. */
  results: Results
  /** Word for word in the others, when the first one has other words for it. */
  inOthers: InOtherWords[]
  /** Those come before the first one's: they have it the way it was typed, or it's the Bible somebody reads in. */
  othersFirst: boolean
  /** Whether it sounds like something that hurts, and where the help goes. */
  help: Help
}

/** 'Charity' is in the first one too, but once, and not where love is patient. */
const HARDLY_ANY = 5

interface Asked {
  part?: Book["part"]
  /** The name of a book. Then only the first one has to look. */
  isABook?: boolean
  readsIn?: VersionId
}

/** What somebody's words find in our Bibles. Server only: it reads all of them. */
export async function findWords(q: string, { part, isABook = false, readsIn = FIRST }: Asked = {}): Promise<FoundWords> {
  const first = await searchBible(q, part)
  if (isABook) return { results: first, inOthers: [], othersFirst: false, help: null }
  // 'Charity suffereth long bible verse' is a question, and only half of it is in the Bible.
  const words = first.about ?? q
  const itsWay = first.asTyped && !soundsOld(words)
  const few = first.total.old + first.total.new < HARDLY_ANY
  const looks = !part && !first.topic && (!itsWay || few || readsIn !== FIRST)
  const others = looks ? await wordForWord(words) : []
  // Where the first one has it that way too, only the verses that it hasn't, unless it's in the Bible they read in.
  const has = new Set(itsWay ? first.verses.map(({ ref }) => formatRef(ref)) : [])
  const inOthers = others
    .map((other) => (other.version === readsIn ? other : { ...other, verses: other.verses.filter(({ ref }) => !has.has(formatRef(ref))) }))
    .filter(({ verses }) => verses.length > 0)
  if (inOthers.length === 0) return { results: first, inOthers, othersFirst: false, help: helpFor(q, first) }
  if (itsWay) return { results: first, inOthers, othersFirst: inOthers.some(({ version }) => version === readsIn), help: helpFor(q, first) }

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
  return { results, inOthers, othersFirst: true, help }
}
