import { BOOKS } from "@/lib/bible/books"
import type { Ref } from "@/lib/bible/refs"
import type { Found } from "@/lib/bible/search"
import { readChapter } from "@/lib/bible/text"
import { FIRST, OURS, type OurVersion } from "@/lib/bible/versions"

/** Verses that have somebody's words in another Bible than the first one. */
export interface InOtherWords {
  version: OurVersion
  found: Found[]
  /** How many there are. `found` has the first ones. */
  total: number
}

const MOST = 10

interface Line {
  ref: Ref
  text: string
  words: string
}
const all = new Map<OurVersion, Promise<Line[]>>()

const plain = (text: string) =>
  ` ${text
    .normalize("NFD")
    .toLowerCase()
    .replace(/[\u0300-\u036f'’‘]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `

async function linesOf(version: OurVersion): Promise<Line[]> {
  const lines: Line[] = []
  for (const book of BOOKS) {
    for (let chapter = 1; chapter <= book.chapters; chapter++) {
      for (const { n, text } of (await readChapter(book, chapter, version))!.verses) {
        lines.push({ ref: { book: book.code, chapter, verse: n, toChapter: chapter, toVerse: n }, text, words: plain(text) })
      }
    }
  }
  return lines
}

/** The verse, cut up so that what they typed can be marked. There may be a comma in it, or more than one space. */
function inPieces(text: string, phrase: string): Found["pieces"] {
  const words = phrase.trim().split(" ").map((word) => [...word].join("['’]?"))
  const [there] = text.match(new RegExp(`\\b${words.join("[^A-Za-z0-9]+")}\\b`, "i")) ?? []
  if (!there) return [{ text, marked: false }]
  const at = text.indexOf(there)
  const pieces = [
    { text: text.slice(0, at), marked: false },
    { text: there, marked: true },
    { text: text.slice(at + there.length), marked: false },
  ]
  return pieces.filter((piece) => piece.text)
}

/** Our first Bible has the English of today. Whoever types one of these remembers it from an older one. */
const OLD = /\b(thy|thine|thou|thee|ye|unto|hath|doth|shalt)\b/i
export const soundsOld = (typed: string) => OLD.test(typed)

/**
 * "Charity suffereth long" is nowhere in our first Bible, and word for word in
 * the King James. For when somebody remembers it from there.
 */
export async function wordForWord(typed: string): Promise<InOtherWords[]> {
  const phrase = plain(typed)
  // A word like 'the' would be half of the Bible.
  if (phrase.trim().length < 5) return []
  const others = OURS.map(({ id }) => id).filter((id) => id !== FIRST)
  const found = await Promise.all(
    others.map(async (version) => {
      if (!all.has(version)) all.set(version, linesOf(version))
      const lines = (await all.get(version)!).filter(({ words }) => words.includes(phrase))
      return { version, found: lines.slice(0, MOST).map(({ ref, text }) => ({ ref, pieces: inPieces(text, phrase) })), total: lines.length }
    }),
  )
  return found.filter(({ total }) => total > 0)
}
