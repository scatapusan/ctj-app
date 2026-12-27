import type { Book } from "@/lib/bible/books"
import { FIRST, type OurVersion } from "@/lib/bible/versions"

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

/** A number goes up whenever that one's words change. Phones that keep the whole of it then get it again. public/sw.js knows them by what's before the dash. */
export const FILES: Record<OurVersion, string> = { bsb: "bsb-1", kjv: "kjv-1" }

/** Where a phone gets one book. */
export const bookFile = ({ slug }: Book, version: OurVersion = FIRST) => `/bible/data/${FILES[version]}/${slug}`
