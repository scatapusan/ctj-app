import { bookByCode, type Book } from "@/lib/bible/books"
import { formatRefs, parseRefs, type Ref } from "@/lib/bible/refs"

export { asQuote } from "@/lib/bible/quote"

/**
 * The Berean Bible (BSB), kept in content/bible. Server only: one book is up to
 * 220 KB, and a phone is only ever sent the verses it shows.
 */

interface BookFile {
  chapters: { v: string[]; p?: number[]; poem?: boolean; title?: string }[]
}

export interface Verse {
  n: number
  text: string
  /** Begins a paragraph. */
  starts: boolean
}

export interface ChapterText {
  number: number
  /** A psalm's own heading, such as "A Psalm of David." */
  title: string | null
  /** Set out in lines instead of paragraphs. */
  poem: boolean
  verses: Verse[]
}

const files = new Map<string, Promise<BookFile>>()

function open(code: string): Promise<BookFile> {
  let file = files.get(code)
  if (!file) {
    file = import(`../../content/bible/${code}.json`).then((loaded) => loaded.default as BookFile)
    files.set(code, file)
  }
  return file
}

export async function readChapter(book: Book, number: number): Promise<ChapterText | null> {
  const chapter = (await open(book.code)).chapters[number - 1]
  if (!chapter) return null
  const starts = new Set(chapter.p)
  return {
    number,
    title: chapter.title ?? null,
    poem: chapter.poem === true,
    // Verses the oldest manuscripts don't have are left out, and the numbers skip them.
    verses: chapter.v.map((text, i) => ({ n: i + 1, text, starts: starts.has(i + 1) })).filter((verse) => verse.text),
  }
}

/** The words of one stretch, chapter by chapter. Null when it isn't in the Bible: John 3:99. */
export async function readPassage(ref: Ref): Promise<ChapterText[] | null> {
  const parts: ChapterText[] = []
  for (let number = ref.chapter; number <= ref.toChapter; number++) {
    const chapter = await readChapter(bookByCode(ref.book), number)
    if (!chapter) return null
    const from = number === ref.chapter ? (ref.verse ?? 1) : 1
    const to = number === ref.toChapter ? (ref.toVerse ?? Infinity) : Infinity
    const verses = chapter.verses.filter((verse) => verse.n >= from && verse.n <= to)
    if (verses.length === 0 || (to !== Infinity && to > chapter.verses.at(-1)!.n)) return null
    parts.push({ ...chapter, title: from === 1 ? chapter.title : null, verses })
  }
  return parts
}

/** Every stretch someone named, with its words. Null unless all of them are in the Bible. */
export async function readPassages(text: string): Promise<{ ref: Ref; parts: ChapterText[] }[] | null> {
  const refs = parseRefs(text)
  if (!refs) return null
  const read = await Promise.all(refs.map(async (ref) => ({ ref, parts: await readPassage(ref) })))
  return read.some(({ parts }) => parts === null) ? null : (read as { ref: Ref; parts: ChapterText[] }[])
}

/** What someone typed, written our way: 'jn 15:1-8' is 'John 15:1-8'. Null when it isn't in the Bible. */
export async function findPassage(text: string): Promise<string | null> {
  const read = await readPassages(text)
  return read && formatRefs(read.map(({ ref }) => ref))
}
