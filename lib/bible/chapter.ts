import type { Book } from "@/lib/bible/books"

/**
 * How a book is written down in content/bible, and a chapter made from it. The
 * server does this, and so does a phone that keeps the whole Bible.
 */
export interface BookFile {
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

export function chapterOf(file: BookFile, number: number): ChapterText | null {
  const chapter = file.chapters[number - 1]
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

/** Goes up whenever content/bible changes. Phones that keep the whole Bible then get it again. */
export const BIBLE_VERSION = "bsb-1"

/** Where a phone gets one book. */
export const bookFile = ({ slug }: Book) => `/bible/data/${BIBLE_VERSION}/${slug}`
