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
  /** Where a sentence ends, if a phrase must not go on after that. */
  private stopAt: string | undefined
  private phrases: Part[][]
  /** The phrases that can begin with a word, and those that can begin with anything. */
  private beginWith = new Map<string, number[]>()
  private anywhere: number[] = []

  constructor(list: string, small: Set<string>, stopAt?: string) {
    this.small = small
    this.stopAt = stopAt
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

  /** Every way that one of them fits here, until `willDo` says that this one will: the places of the words that it names, not of the ones it skips. */
  private fitsAt(words: string[], at: number, willDo: (named: number[]) => boolean): boolean {
    const here = [...(this.beginWith.get(words[at]) ?? []), ...this.anywhere].sort((a, b) => a - b)
    return here.some((i) => this.follow(this.phrases[i], 0, words, at, [], willDo))
  }

  /** As much as it can take, like a regular expression. */
  private follow(phrase: Part[], n: number, words: string[], at: number, named: number[], willDo: (named: number[]) => boolean): boolean {
    const { skip, optional, words: these, like } = phrase[n]
    if (skip) {
      let most = at
      while (most < at + MOST_SKIPPED && most < words.length && words[most] !== this.stopAt) most++
      for (let to = most; to >= at; to--) if (this.next(phrase, n + 1, words, to, named, willDo)) return true
      return false
    }
    const word = words[at]
    if (word !== undefined && (these.has(word) || like.some((fits) => fits(word))) && this.next(phrase, n + 1, words, at + 1, [...named, at], willDo)) return true
    return optional && this.next(phrase, n + 1, words, at, named, willDo)
  }

  private next(phrase: Part[], n: number, words: string[], at: number, named: number[], willDo: (named: number[]) => boolean): boolean {
    if (n === phrase.length) return willDo(named)
    let from = at
    while (this.small.has(words[from])) from++
    for (; from >= at; from--) if (this.follow(phrase, n, words, from, named, willDo)) return true
    return false
  }

  /** Whether one of them is there. One that `isNothing` doesn't count. */
  isIn = (words: string[], isNothing: (named: number[]) => boolean = () => false): boolean =>
    words.some((_, at) => this.fitsAt(words, at, (named) => !isNothing(named)))

  /** The words that each of them names, wherever they are. */
  allIn(words: string[]): Set<number>[] {
    const all: Set<number>[] = []
    words.forEach((_, at) => this.fitsAt(words, at, (named) => all.push(new Set(named)) < 0))
    return all
  }
}
