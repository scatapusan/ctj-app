import type { ChapterText } from "@/lib/bible/text"

/** The Bible's words on their own, outside the page they're read on. Safe on both sides. */

/** In letters. More than this is too small to read on a phone. */
export const MOST_ON_A_PICTURE = 420

/**
 * A verse or two to stand alone, on a card or in a message. A speech often runs
 * over many verses, so its marks open in one and close in another. Here both
 * are there, or neither when all of it is one person speaking. Where verses were
 * skipped, it says so.
 */
export function asQuote(parts: ChapterText[]): string {
  const text = parts
    .map((part, i) => {
      const words = part.verses.map((verse) => verse.text).join(" ")
      const before = parts[i - 1]
      const runsOn = !before || (part.number === before.number + 1 && part.verses[0].n === 1)
      return runsOn ? words : `… ${words}`
    })
    .join(" ")

  let speaking = false
  let start = ""
  const marked = text.replace(/[“”]/g, (mark) => {
    // In print, a speech gets an opening mark again at every new paragraph.
    const goesOn = speaking && mark === "“"
    if (!speaking && mark === "”") start = "“"
    speaking = mark === "“"
    return goesOn ? "" : mark
  })
  let quote = `${start}${marked}${speaking ? "”" : ""}`
  // The Tagalog Bible has [brackets] that open in one verse and close in another. Half of a pair says nothing.
  quote = quote.replace(/^([^[]*)\]/, "$1").replace(/\[([^\]]*)$/, "$1")
  // ’ is also the apostrophe, so only a closing one at the very end can be told apart.
  if (!quote.includes("‘")) quote = quote.replace(/([.!?,;])’(”?)$/, "$1$2")
  return quote.replace(/^“([^“”]*)”$/, "$1").replace(/^‘([^‘]*)’$/, "$1")
}

/** To paste in a chat: '"The LORD is my shepherd; I shall not want." Psalm 23:1 (BSB)'. */
export function asMessage(parts: ChapterText[], reference: string, version = "BSB"): string {
  const quote = asQuote(parts)
  // Words that somebody says have quote marks of their own.
  return `${/[“”]/.test(quote) ? quote : `"${quote}"`} ${reference} (${version})`
}
