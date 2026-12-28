import { bookByCode, type Book } from "@/lib/bible/books"
import { numbersOf } from "@/lib/bible/chapter"
import { helpFor, type Help } from "@/lib/bible/hurts"
import { isTagalog, searchTagalog } from "@/lib/bible/in-tagalog"
import { formatRef } from "@/lib/bible/refs"
import { searchBible, type Found, type Results } from "@/lib/bible/search"
import { readChapter } from "@/lib/bible/text"
import { FIRST, isOurs, type VersionId } from "@/lib/bible/versions"
import { OTHER_ENGLISH, soundsOld, wordForWord, type InOtherWords } from "@/lib/bible/word-for-word"

export interface FoundWords {
  /** In our first Bible, or for Tagalog words in the Tagalog one. */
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

/** Nobody types this much of a Tagalog verse by chance. 'Patayin n’yo na lang ako' is in one as well (Numbers 11), and whoever types that means themselves. */
const SURELY_A_VERSE = 8
/** With this much of one, it's no longer a guess what it is. What's on the lists still counts. */
const LIKELY_A_VERSE = 6

/** What Tagalog words find in the Tagalog Bible. Null when they aren't Tagalog. */
async function findTagalog(q: string, first: Results, part?: Book["part"]): Promise<FoundWords | null> {
  const words = first.about ?? q
  const isNothing = first.total.old + first.total.new === 0 && !first.instead
  // 'Pananamplataya' has a slip in it, and what it should be is Tagalog.
  const right = (await isTagalog(words, isNothing)) ? words : first.instead && (await isTagalog(first.instead)) ? first.instead : null
  if (!right) return null
  const found = await searchTagalog(right, { part, topic: first.topic ? first.byHeart.map(({ ref }) => ref) : undefined })
  const results: Results = { ...found, ...(first.about && { about: first.about }), ...(right !== words && { instead: right }) }

  // It's never less help than without a Tagalog Bible, but for whoever typed half a verse of it.
  const ofAVerse = results.asTyped ? words.trim().split(/\s+/).length : 0
  const help = helpFor(q, ofAVerse >= LIKELY_A_VERSE ? { ...first, nearly: true } : first)
  return { results, inOthers: [], othersFirst: false, help: ofAVerse < SURELY_A_VERSE ? help : help === "first" ? "beside" : null }
}

/** The verses that many look for, 'love' or 'exam', in the Bible somebody reads in. They open in that one, so those are the words to show. What was found in Tagalog stays in Tagalog. */
async function inTheirWords(known: Found[], readsIn: VersionId): Promise<Found[]> {
  if (!isOurs(readsIn) || readsIn === FIRST) return known
  return Promise.all(
    known.map(async (one) => {
      if (one.version) return one
      const chapter = await readChapter(bookByCode(one.ref.book), one.ref.chapter, readsIn)
      const verse = chapter?.verses.find((verse) => numbersOf(verse).includes(one.ref.verse!))
      return verse ? { ref: one.ref, version: readsIn, pieces: [{ text: verse.text, marked: false }] } : one
    }),
  )
}

interface Asked {
  part?: Book["part"]
  /** The name of a book. Then only the first one has to look. */
  isABook?: boolean
  readsIn?: VersionId
}

/** What somebody's words find in our Bibles. Server only: it reads all of them. */
export async function findWords(q: string, asked: Asked = {}): Promise<FoundWords> {
  const found = await find(q, asked)
  return { ...found, results: { ...found.results, byHeart: await inTheirWords(found.results.byHeart, asked.readsIn ?? FIRST) } }
}

async function find(q: string, { part, isABook = false, readsIn = FIRST }: Asked): Promise<FoundWords> {
  const first = await searchBible(q, part)
  if (isABook) return { results: first, inOthers: [], othersFirst: false, help: null }
  const tagalog = await findTagalog(q, first, part)
  if (tagalog) return tagalog
  // 'Charity suffereth long bible verse' is a question, and only half of it is in the Bible.
  const words = first.about ?? q
  const itsWay = first.asTyped && !soundsOld(words)
  const few = first.total.old + first.total.new < HARDLY_ANY
  // Theirs is always looked in, and comes first.
  const theirs = isOurs(readsIn) && readsIn !== FIRST ? [readsIn] : []
  const among = [...theirs, ...(!itsWay || few ? OTHER_ENGLISH.filter((id) => id !== readsIn) : [])]
  const others = !part && !first.topic ? await wordForWord(words, among) : []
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
