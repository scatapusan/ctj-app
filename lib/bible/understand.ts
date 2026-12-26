import { nearestBook } from "@/lib/bible/books"
import { parseRefs, wholeChapter, type Ref } from "@/lib/bible/refs"

/** People add the Bible they use: 'john 3:16 niv'. */
const WHICH_BIBLE = /[\s,]+\(?(?:niv|nlt|esv|n?kjv|msg|amp|csb|nasb|bsb|gnt|cev|mbb(?:tag|05)?|rtpv(?:05)?|asnd|abtag|adb|tagalog|filipino)\)?$/i

/** 'John chapter 3 verse 16' the way we write it. */
const inNumbers = (typed: string) =>
  typed
    .replace(WHICH_BIBLE, "")
    .replace(/\b(?:chapter|chap|ch|kabanata)\b\.?\s*(?=\d)/gi, "")
    .replace(/(\d)[\s,]*\b(?:verses?|vers|ver|vv?|vs|talata|bersikulo)\b\.?\s*(?=\d)/gi, "$1:")
    .replace(/(\d)\s*\b(?:to|until|hanggang)\b\s*(?=\d)/gi, "$1-")
    .trim()

/** With a slip or two in a book's name put right. */
const spelledRight = (typed: string) =>
  typed.replace(/((?:^|[;,])\s*)((?:[123]\s*)?[^\d;,]+?)(?=\.?\s*\d)/g, (_, start: string, name: string) => `${start}${nearestBook(name)?.name ?? name}`)

/** What was typed in the search box, when it's a place in the Bible. It forgives more than parseRefs, which our own lessons go through. */
export function understand(typed: string): Ref[] | null {
  const plainly = inNumbers(typed)
  return parseRefs(typed) ?? parseRefs(plainly) ?? parseRefs(spelledRight(plainly))
}

/** 'john 316' has no colon and no space, so it's every place that it could be. Not all of them have to be in the Bible. */
export function runTogether(typed: string): Ref[] {
  const [, name, digits] = /^(.*\D)\s*(\d{3,5})$/.exec(inNumbers(typed)) ?? []
  const book = name && nearestBook(name)
  if (!book) return []
  return [1, 2, 3].flatMap((long) => {
    const [chapter, verse] = [Number(digits.slice(0, long)), digits.slice(long)]
    if (!verse || verse.startsWith("0") || chapter > book.chapters) return []
    return [{ ...wholeChapter(book, chapter), verse: Number(verse), toVerse: Number(verse) }]
  })
}
