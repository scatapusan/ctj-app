import { bookByCode } from "@/lib/bible/books"
import type { Ref } from "@/lib/bible/refs"
import { asQuote, readChapter } from "@/lib/bible/text"
import { asInAMissal, runTogether, understand, withoutItsNumber } from "@/lib/bible/understand"

/** One of the places somebody typed. */
export interface Place {
  ref: Ref
  /** How it begins. Null when its chapter ends before that: John 3:99. */
  begins: string | null
  /** The last verse of its chapter. */
  last: number
}

async function placeOf(ref: Ref): Promise<Place> {
  const chapter = (await readChapter(bookByCode(ref.book), ref.chapter))!
  const last = chapter.verses.at(-1)!.n
  // Matthew 17:21 is there in the King James, and the reader says so.
  if (ref.verse !== null && ref.verse === ref.toVerse && ref.verse < last && !chapter.verses.some(({ n }) => n === ref.verse)) {
    return { ref, begins: "The oldest copies of the Bible don't have this verse.", last }
  }
  const [first, second] = chapter.verses.filter(({ n }) => n >= (ref.verse ?? 1))
  const isMore = second && (ref.verse === null || ref.toChapter > ref.chapter || second.n <= ref.toVerse!)
  return {
    ref,
    begins: first ? asQuote([{ ...chapter, verses: isMore ? [first, second] : [first] }]) : null,
    last,
  }
}

/** The places in the Bible that someone typed. Null when it's something else. Server only: it reads the text. */
export async function lookUp(typed: string): Promise<Place[] | null> {
  const missal = asInAMissal(typed)
  if (missal) {
    const verse = await Promise.all(missal.verse.map(placeOf))
    if (verse.every(({ begins }) => begins !== null)) return [...verse, ...(await Promise.all((missal.orChapters ?? []).map(placeOf)))]
  }
  const refs = understand(typed)
  if (refs) return Promise.all(refs.map(placeOf))
  // Of what 'Corinthians 13' and 'john 316' could be, only what's in the Bible.
  const could = [...withoutItsNumber(typed), ...runTogether(typed)]
  const places = (await Promise.all(could.map(placeOf))).filter(({ begins }) => begins !== null)
  return places.length > 0 ? places : null
}
