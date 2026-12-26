import { BOOKS, bookByCode, findBook, type Book } from "@/lib/bible/books"

/** A stretch of the Bible. Without verses it's whole chapters. */
export interface Ref {
  book: string
  chapter: number
  verse: number | null
  toChapter: number
  toVerse: number | null
}

export const wholeChapter = (book: Book, chapter: number, toChapter = chapter): Ref => ({
  book: book.code,
  chapter,
  verse: null,
  toChapter,
  toVerse: null,
})

/** The chapter before this one or after it, on into the next book. Null at either end of the Bible. */
export function chapterBeside({ book, chapter }: Ref, step: 1 | -1): Ref | null {
  const here = bookByCode(book)
  if (chapter + step >= 1 && chapter + step <= here.chapters) return wholeChapter(here, chapter + step)
  const beside = BOOKS[BOOKS.indexOf(here) + step]
  return beside ? wholeChapter(beside, step === 1 ? 1 : beside.chapters) : null
}

/** Verses of one chapter as stretches of it: 16, 17, 18 and 21 are '16-18' and '21'. */
export function stretches(chapter: Ref, verses: number[]): Ref[] {
  const refs: Ref[] = []
  for (const n of [...verses].sort((a, b) => a - b)) {
    const last = refs.at(-1)
    if (last?.toVerse === n - 1) last.toVerse = n
    else refs.push({ ...chapter, verse: n, toVerse: n })
  }
  return refs
}

/** Psalms is the book, Psalm 23 is one of them. */
const nameIn = (code: string) => (code === "PSA" ? "Psalm" : bookByCode(code).name)

/** 'John 15:1-8', 'Psalm 23', 'Mark 5:21-6:6', 'Mark 1-2', 'Jude 3'. */
export function formatRef({ book, chapter, verse, toChapter, toVerse }: Ref): string {
  const name = nameIn(book)
  const oneChapter = bookByCode(book).chapters === 1
  if (verse === null) {
    if (oneChapter) return name
    return `${name} ${chapter}${toChapter > chapter ? `-${toChapter}` : ""}`
  }
  const start = oneChapter ? `${verse}` : `${chapter}:${verse}`
  if (toChapter > chapter) return `${name} ${start}-${toChapter}:${toVerse}`
  return `${name} ${start}${toVerse !== null && toVerse > verse ? `-${toVerse}` : ""}`
}

/** Several, one after the other: 'Proverbs 13:20; 17:17'. */
export function formatRefs(refs: Ref[]): string {
  return refs
    .map((ref, i) => {
      const text = formatRef(ref)
      const name = nameIn(ref.book)
      return i > 0 && refs[i - 1].book === ref.book ? text.slice(name.length + 1) : text
    })
    .join("; ")
}

/** Verses picked one by one, the way people write those: 'John 3:16-18, 21'. */
export function formatVerses(refs: Ref[]): string {
  return refs
    .map((ref, i) => {
      const before = refs[i - 1]
      const text = formatRef(ref)
      if (before?.book !== ref.book) return i > 0 ? `; ${text}` : text
      const numbers = text.slice(nameIn(ref.book).length + 1)
      return before.toChapter === ref.chapter ? `, ${numbers.replace(/^\d+:/, "")}` : `; ${numbers}`
    })
    .join("")
}

const NUMBERS = /^(\d+)(?:[:.](\d+))?(?:-(?:(\d+)[:.])?(\d+))?$/

function parseOne(text: string, before: Ref | null, sameChapter: boolean): Ref | null {
  const cleaned = text
    .replace(/[–—]/g, "-")
    .replace(/\s*([:.-])\s*(?=\d)/g, "$1")
    // On a phone's keyboard the colon is one screen further, so people leave it out: 'john 3 16'.
    .replace(/(\d)\s+(\d+(?:-\d+)?)$/, "$1:$2")
    .trim()
  const named = cleaned.match(/^((?:[123]\s*|[iI]{1,3}\s+)?[^\d]+?)\.?\s*(\d.*)?$/)
  // '17:17' after 'Proverbs 13:20' is still Proverbs.
  const book = named ? findBook(named[1]) : before && /^\d/.test(cleaned) ? bookByCode(before.book) : null
  if (!book) return null
  const numbers = named ? (named[2] ?? "") : cleaned
  if (!numbers) return wholeChapter(book, 1)

  const match = numbers.match(NUMBERS)
  if (!match) return null
  const [a, b, c, d] = match.slice(1).map((part) => (part === undefined ? null : Number(part))) as [number, number | null, number | null, number | null]

  let ref: Ref
  // Jude 3 is a verse, because Jude has no chapters to speak of. So is the 13 in '1-6, 13'.
  if (b === null && c === null && (book.chapters === 1 || (sameChapter && before?.verse))) {
    const chapter = book.chapters === 1 ? 1 : before!.toChapter
    ref = { book: book.code, chapter, verse: a, toChapter: chapter, toVerse: d ?? a }
  } else if (b === null) {
    if (c !== null) return null
    ref = wholeChapter(book, a, d ?? a)
  } else {
    ref = { book: book.code, chapter: a, verse: b, toChapter: c ?? a, toVerse: d ?? b }
  }

  const { chapter, verse, toChapter, toVerse } = ref
  const forwards = toChapter > chapter || (toChapter === chapter && (toVerse ?? 0) >= (verse ?? 0))
  return chapter >= 1 && toChapter <= book.chapters && verse !== 0 && forwards ? ref : null
}

/** What someone typed, as one or more stretches. Null when any part of it can't be read. */
export function parseRefs(text: string): Ref[] | null {
  const refs: Ref[] = []
  for (const part of text.split(";").map((one) => one.trim()).filter(Boolean)) {
    for (const [i, piece] of part.split(",").map((one) => one.trim()).filter(Boolean).entries()) {
      const ref = parseOne(piece, refs.at(-1) ?? null, i > 0)
      if (!ref) return null
      refs.push(ref)
    }
  }
  return refs.length > 0 ? refs : null
}

export function parseRef(text: string): Ref | null {
  const refs = parseRefs(text)
  return refs?.length === 1 ? refs[0] : null
}

/** Where it's read in the app, with its verses marked. */
export const refHref = (ref: Ref): string => refsHref([ref])

/** The same for several from one chapter. What's in another chapter can't be marked on the same page. */
export function refsHref([first, ...others]: Ref[]): string {
  const page = `/bible/${bookByCode(first.book).slug}/${first.chapter}`
  const marked = [first, ...others.filter((ref) => ref.book === first.book && ref.chapter === first.chapter)]
    .filter(({ verse }) => verse !== null)
    .map(({ chapter, verse, toChapter, toVerse }) => {
      const to = toChapter > chapter ? "end" : toVerse
      return `${verse}${to !== verse ? `-${to}` : ""}`
    })
  return marked.length > 0 ? `${page}?v=${marked.join(",")}` : page
}

/** All in one chapter, so they can be marked on the same page. */
export const isOnePage = ([first, ...others]: Ref[]) => others.every((ref) => ref.book === first.book && ref.chapter === first.chapter)

/**
 * For looking something up: what an event is about, or a search. A whole chapter
 * says 'all' then, so that it doesn't take anyone's place in what they're reading
 * (see chapter.tsx). Several from here and there are listed first.
 */
export function lookUpHref(refs: Ref[]): string {
  if (!isOnePage(refs)) return `/bible?${new URLSearchParams({ q: formatRefs(refs) })}`
  const href = refsHref(refs)
  return href.includes("?") ? href : `${href}?v=all`
}

/** Which verses an address marks: '16', '16-18', '21-end', '1-6,13-16'. None for 'all'. */
export function isMarked(v: string, n: number): boolean {
  return v.split(",").some((stretch) => {
    const [, from, to] = stretch.match(/^(\d+)(?:-(\d+|end))?$/) ?? []
    return n >= Number(from) && n <= (to === "end" ? Infinity : Number(to ?? from))
  })
}

/** Versions we may link to but not copy. The numbers are YouVersion's own. */
const VERSIONS = { NIV: 111, MBB05: 144 } as const
export type LinkedVersion = keyof typeof VERSIONS

export function bibleAppHref({ book, chapter, verse, toChapter, toVerse }: Ref, version: LinkedVersion): string {
  const verses = verse === null || toChapter > chapter ? "" : `.${verse}${toVerse !== verse ? `-${toVerse}` : ""}`
  return `https://www.bible.com/bible/${VERSIONS[version]}/${book}.${chapter}${verses}.${version}`
}
