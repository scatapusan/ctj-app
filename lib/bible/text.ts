import { bookByCode, type Book } from "@/lib/bible/books"
import { chapterOf, numbersOf, type BookFile, type ChapterText } from "@/lib/bible/chapter"
import { formatRefs, parseRefs, type Ref } from "@/lib/bible/refs"
import { FIRST, type OurVersion } from "@/lib/bible/versions"

export { asQuote } from "@/lib/bible/quote"
export type { ChapterText, Verse } from "@/lib/bible/chapter"

/**
 * The Bibles that are free for everyone, kept in content. The Berean Bible (BSB)
 * is the one that everything else goes by. Server only: one book is up to 220 KB,
 * and a phone is only sent the verses it shows, unless somebody asks to keep the
 * whole Bible on it (app/bible/data).
 */
const FROM: Record<OurVersion, (code: string) => Promise<{ default: unknown }>> = {
  bsb: (code) => import(`../../content/bible/${code}.json`),
  kjv: (code) => import(`../../content/bible-kjv/${code}.json`),
  asnd: (code) => import(`../../content/bible-asnd/${code}.json`),
}
const files = new Map<string, Promise<BookFile>>()

export function openBook({ code }: Book, version: OurVersion = FIRST): Promise<BookFile> {
  const name = `${version} ${code}`
  let file = files.get(name)
  if (!file) {
    file = FROM[version](code).then((loaded) => loaded.default as BookFile)
    files.set(name, file)
  }
  return file
}

export const readChapter = async (book: Book, number: number, version?: OurVersion): Promise<ChapterText | null> => chapterOf(await openBook(book, version), number)

/** The words of one stretch, chapter by chapter. Null when it isn't in the Bible: John 3:99. */
export async function readPassage(ref: Ref, version?: OurVersion): Promise<ChapterText[] | null> {
  const parts: ChapterText[] = []
  for (let number = ref.chapter; number <= ref.toChapter; number++) {
    const chapter = await readChapter(bookByCode(ref.book), number, version)
    if (!chapter) return null
    const from = number === ref.chapter ? (ref.verse ?? 1) : 1
    const to = number === ref.toChapter ? (ref.toVerse ?? Infinity) : Infinity
    const verses = chapter.verses.filter((verse) => (verse.to ?? verse.n) >= from && verse.n <= to)
    if (verses.length === 0 || (to !== Infinity && to > numbersOf(chapter.verses.at(-1)!).at(-1)!)) return null
    parts.push({ ...chapter, title: from === 1 ? chapter.title : null, verses })
  }
  return parts
}

/** Every stretch someone named, with its words. Null unless all of them are in the Bible. */
export async function readPassages(text: string, version?: OurVersion): Promise<{ ref: Ref; parts: ChapterText[] }[] | null> {
  const refs = parseRefs(text)
  if (!refs) return null
  const read = await Promise.all(refs.map(async (ref) => ({ ref, parts: await readPassage(ref, version) })))
  return read.some(({ parts }) => parts === null) ? null : (read as { ref: Ref; parts: ChapterText[] }[])
}

/** What someone typed, written our way: 'jn 15:1-8' is 'John 15:1-8'. Null when it isn't in the Bible. */
export async function findPassage(text: string): Promise<string | null> {
  const read = await readPassages(text)
  return read && formatRefs(read.map(({ ref }) => ref))
}
