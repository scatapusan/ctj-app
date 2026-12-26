import { slips } from "@/lib/slips"

/**
 * Finds phrases in a text, word by word. One big regular expression would do the
 * same, but a cheap phone needs seconds to get that ready.
 *
 * One phrase a line:
 *   a/b    either word
 *   a?     may be missing
 *   ..     up to four words of any kind
 *   *a*    anywhere inside a word
 *   ~a     one slip of the thumb in it is fine
 * What's in `small` may always come in between.
 */

const MOST_SKIPPED = 4

interface Part {
  /** '..' */
  skip: boolean
  optional: boolean
  words: Set<string>
  /** For words with a star or a wave. */
  like: ((word: string) => boolean)[]
}

function readPart(text: string): Part {
  const optional = text.endsWith("?")
  const part: Part = { skip: text === "..", optional, words: new Set(), like: [] }
  if (part.skip) return part
  for (const word of (optional ? text.slice(0, -1) : text).split("/")) {
    if (word.includes("*")) {
      const pattern = new RegExp(`^${word.replace(/\*/g, "[a-z]*")}$`)
      part.like.push((typed) => pattern.test(typed))
    } else if (word.startsWith("~")) part.like.push((typed) => Math.abs(typed.length + 1 - word.length) <= 1 && slips(typed, word.slice(1)) <= 1)
    else part.words.add(word)
  }
  return part
}

export class Phrases {
  private small: Set<string>
  private phrases: Part[][]
  /** The phrases that can begin with a word, and those that can begin with anything. */
  private beginWith = new Map<string, number[]>()
  private anywhere: number[] = []

  constructor(list: string, small: Set<string>) {
    this.small = small
    const parts = new Map<string, Part>()
    const part = (text: string) => {
      if (!parts.has(text)) parts.set(text, readPart(text))
      return parts.get(text)!
    }
    this.phrases = list.trim().split(/\s*\n\s*/).map((line) => line.split(" ").map(part))
    this.phrases.forEach((phrase, i) => {
      const first = phrase.slice(0, phrase.findIndex(({ optional }) => !optional) + 1)
      if (first.some(({ skip, like }) => skip || like.length > 0)) this.anywhere.push(i)
      else for (const word of new Set(first.flatMap(({ words }) => [...words]))) this.beginWith.set(word, [...(this.beginWith.get(word) ?? []), i])
    })
  }

  /** Where the first one is that begins here ends. Null when none does. */
  private endOf(words: string[], at: number): number | null {
    const here = [...(this.beginWith.get(words[at]) ?? []), ...this.anywhere].sort((a, b) => a - b)
    for (const i of here) {
      const end = this.follow(this.phrases[i], 0, words, at)
      if (end !== null) return end
    }
    return null
  }

  /** As much as it can take, like a regular expression. */
  private follow(phrase: Part[], n: number, words: string[], at: number): number | null {
    const { skip, optional, words: these, like } = phrase[n]
    if (skip) {
      for (let to = Math.min(at + MOST_SKIPPED, words.length); to >= at; to--) {
        const end = this.next(phrase, n + 1, words, to)
        if (end !== null) return end
      }
      return null
    }
    const word = words[at]
    if (word !== undefined && (these.has(word) || like.some((fits) => fits(word)))) {
      const end = this.next(phrase, n + 1, words, at + 1)
      if (end !== null) return end
    }
    return optional ? this.next(phrase, n + 1, words, at) : null
  }

  private next(phrase: Part[], n: number, words: string[], at: number): number | null {
    if (n === phrase.length) return at
    let from = at
    while (this.small.has(words[from])) from++
    for (; from >= at; from--) {
      const end = this.follow(phrase, n, words, from)
      if (end !== null) return end
    }
    return null
  }

  isIn = (words: string[]) => words.some((_, at) => this.endOf(words, at) !== null)

  /** The words that are left when each of them is taken out. */
  takenOutOf(words: string[]): string[] {
    const left: string[] = []
    for (let at = 0; at < words.length; ) {
      const end = this.endOf(words, at)
      if (end !== null && end > at) at = end
      else left.push(words[at++])
    }
    return left
  }
}
