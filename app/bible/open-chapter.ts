import type { Metadata } from "next"
import { bookBySlug, type Book } from "@/lib/bible/books"
import type { ChapterText } from "@/lib/bible/chapter"
import { formatRef, wholeChapter, type Ref } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { FIRST, versionById, type OurVersion, type VersionId } from "@/lib/bible/versions"
import { linkPreview } from "@/lib/link-preview"

/** What an address of a chapter means: /bible/john/3. Null when there's no such chapter. */
export function chapterAt({ book: slug, chapter }: { book: string; chapter: string }): { book: Book; here: Ref } | null {
  const book = bookBySlug(slug)
  const number = /^[1-9]\d{0,2}$/.test(chapter) ? Number(chapter) : 0
  return book && number > 0 && number <= book.chapters ? { book, here: wholeChapter(book, number) } : null
}

export async function openOurs(address: { book: string; chapter: string }, version: OurVersion = FIRST): Promise<{ here: Ref; text: ChapterText } | null> {
  const at = chapterAt(address)
  const text = at && (await readChapter(at.book, at.here.chapter, version))
  return text ? { here: at.here, text } : null
}

/** How a link to it looks in a chat. */
export function chapterPreview({ here, text }: { here: Ref; text: ChapterText }, version: VersionId = FIRST): Metadata {
  const words = text.verses.slice(0, 3).map((verse) => verse.text).join(" ")
  const name = version === FIRST ? formatRef(here) : `${formatRef(here)} (${versionById(version).short})`
  return linkPreview(name, words.length > 160 ? `${words.slice(0, words.lastIndexOf(" ", 160))}…` : words)
}
