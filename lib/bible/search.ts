import { BOOKS, type Book } from "@/lib/bible/books"
import { byHeart } from "@/lib/bible/by-heart"
import type { Ref } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { aboutTopic, isRight, whatAbout } from "@/lib/bible/topics"
import { slips } from "@/lib/slips"

/**
 * Finding a verse by its words. Server only: it keeps the whole Bible in memory,
 * and going through all of it takes about a hundredth of a second.
 */

export interface Found {
  ref: Ref
  /** The verse, cut up so that the words they typed can be marked. */
  pieces: { text: string; marked: boolean }[]
}

export interface Results {
  /** Verses with all of the words: the first fifty. A whole phrase comes first, and then it's the Bible's own order. */
  verses: Found[]
  /** How many there are altogether, in each half of the Bible. */
  total: { old: number; new: number }
  /** What people know by heart in those words, in Tagalog or from another Bible. Ours has it in others. */
  byHeart: Found[]
  /** When there are hardly any, the ones that come closest. */
  close: Found[]
  /** Some verse has what they typed, word for word. */
  asTyped: boolean
  /** What it looked for in place of what they typed, when that had a slip in it: 'forgiveness'. */
  instead?: string
  /** What it looked for, of a whole question: 'love' in 'bible verses about love'. */
  about?: string
  /** Many look for it, so `byHeart` has a few verses that are about it. For 'exam' this Bible has no word at all. */
  topic?: boolean
}

interface Line {
  book: Book
  chapter: number
  n: number
  text: string
  /** ' for god so loved the world ' */
  words: string
  /** ' for god so lov the world ', to find what's nearly the same. */
  stems: string
}

interface Bible {
  lines: Line[]
  /** Where each stem is, as places in `lines`. */
  places: Map<string, number[]>
  /** Every word there is, and in how many verses. */
  vocabulary: Map<string, number>
}

const MOST = 50
/** With fewer than this, and none that says it word for word, they may remember it from another Bible. */
const HARDLY_ANY = 4
const MOST_CLOSE = 6
/** How much of it a verse needs. Less than this, and 'love my wifi' finds something for everyone. */
const ENOUGH = 0.3

/** Many people know a verse the way the King James has it. */
const TODAY: Record<string, string> = {
  thy: "your", thine: "your", thou: "you", thee: "you", ye: "you", unto: "to", hath: "has", doth: "does", shalt: "shall",
  honour: "honor", neighbour: "neighbor", saviour: "savior", cant: "cannot", wont: "will not",
}

/** Capitals and quote marks don't matter, nor the comma in 5,000. "God’s" is 'gods', which is also how people type it. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/['’‘]/g, "")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\b(do|does|did|is|are|was|were|has|have|had|should|could|would)nt\b/g, "$1 not")
    .replace(/[a-z]+/g, (word) => TODAY[word] ?? word)

/** 'loves', 'loved', 'loving' and 'loveth' are all 'lov'. */
const stem = (word: string) => word.replace(/^(.{3,}?)(ies|ied|ing|eth|est|ed|es|[sey])$/, "$1")

let bible: Promise<Bible> | null = null

async function readAll(): Promise<Bible> {
  const books = await Promise.all(
    BOOKS.map(async (book) => {
      const chapters = await Promise.all(Array.from({ length: book.chapters }, (_, i) => readChapter(book, i + 1)))
      return chapters.flatMap((chapter) =>
        chapter!.verses.map(({ n, text }) => {
          const words = plain(text)
          return { book, chapter: chapter!.number, n, text, words: ` ${words} `, stems: ` ${words.split(" ").map(stem).join(" ")} ` }
        }),
      )
    }),
  )
  const lines = books.flat()
  const places = new Map<string, number[]>()
  lines.forEach(({ stems }, i) => {
    for (const one of new Set(stems.trim().split(" "))) {
      const at = places.get(one)
      if (at) at.push(i)
      else places.set(one, [i])
    }
  })
  const vocabulary = new Map<string, number>()
  for (const { words } of lines) for (const word of new Set(words.trim().split(" "))) vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1)
  return { lines, places, vocabulary }
}

/** How many slips a word can have and still be the same word. 'wifi' isn't 'wife', and 'depression' isn't 'oppression'. */
const mayBeOff = (word: string) => (word.length < 5 ? 0 : word.length === 5 ? 0.9 : word.length < 9 ? 1 : 2)

/** The word they meant, when it isn't in the Bible and one that's nearly the same is: 'beleive', 'strenght'. Of two, the one that's there more often. */
function meant(word: string, vocabulary: Bible["vocabulary"]): string {
  const least = mayBeOff(word)
  if (least === 0 || /\d/.test(word) || isRight(word)) return word
  let best: { word: string; far: number; often: number } | null = null
  for (const [other, often] of vocabulary) {
    // It's the start of one, so they may not be done typing.
    if (other.startsWith(word)) return word
    const begins = word.length < 9 ? 1 : 2
    if (Math.abs(other.length - word.length) > least || other.slice(0, begins) !== word.slice(0, begins)) continue
    const far = slips(word, other)
    if (far <= least && (!best || far < best.far || (far === best.far && often > best.often))) best = { word: other, far, often }
  }
  return best?.word ?? word
}

/** 'love' also finds loved and loves. But 'sin' would find since and sing, so a short word has to be the whole word. */
const needle = (word: string) => (word.length > 3 ? ` ${word}` : ` ${word} `)

function toFound({ book, chapter, n, text }: Line, isTyped: (word: string) => boolean): Found {
  const words = text.split(/([A-Za-z0-9’]+(?:,\d+)*)/).filter(Boolean)
  const marks = words.map((word) => plain(word).split(" ").some(isTyped))
  const pieces: Found["pieces"] = []
  words.forEach((word, i) => {
    // The space between two of their words is part of what they typed.
    const marked = marks[i] || (word === " " && marks[i - 1] && marks[i + 1])
    const last = pieces.at(-1)
    if (last?.marked === marked) last.text += word
    else pieces.push({ text: word, marked })
  })
  return { ref: { book: book.code, chapter, verse: n, toChapter: chapter, toVerse: n }, pieces }
}

/**
 * The verses that have the most of it: its words, and its words side by side.
 * 'greater is' says far more about which verse they mean than 'is' does, so
 * whatever is rare in the Bible counts for more.
 */
function closest({ lines, places }: Pick<Bible, "lines" | "places">, query: string, found: Line[]): Found[] {
  const stems = plain(query).split(" ").map(stem)
  const scores = new Map<number, number>()
  let most = 0
  const count = (having: number[]) => {
    const weight = Math.log(lines.length / (having.length || 1))
    for (const i of having) scores.set(i, (scores.get(i) ?? 0) + weight)
    most += weight
  }
  const at = (one: string) => places.get(one) ?? []
  for (const one of new Set(stems)) count(at(one))
  for (const pair of new Set(stems.slice(1).map((one, i) => `${stems[i]} ${one}`))) {
    const [first, second] = pair.split(" ").map(at)
    count((first.length < second.length ? first : second).filter((i) => lines[i].stems.includes(` ${pair} `)))
  }
  return [...scores]
    .filter(([i, score]) => score > most * ENOUGH && !found.includes(lines[i]))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MOST_CLOSE)
    .map(([i]) => toFound(lines[i], (word) => stems.includes(stem(word))))
}

const isAt = ({ book, chapter, n }: Line, ref: Ref) => book.code === ref.book && chapter === ref.chapter && n === ref.verse

/** `part` is for looking in half of the Bible only. */
export async function searchBible(asked: string, part?: Book["part"]): Promise<Results> {
  const typed = whatAbout(asked)
  if (!plain(typed)) return { verses: [], total: { old: 0, new: 0 }, byHeart: [], close: [], asTyped: false }
  bible ??= readAll()
  const { lines, places, vocabulary } = await bible
  const asIs = needle(plain(typed))
  const isVerse = asIs.trim().includes(" ") && lines.some((line) => line.words.includes(asIs))
  // Whoever looks in half of the Bible wants to see everything there.
  const topic = part ? [] : aboutTopic(typed, isVerse)
  const known = topic.length > 0 ? { refs: topic, sure: true } : byHeart(typed)
  const asTyped = plain(typed).split(" ")
  // Tagalog isn't English with slips in it.
  const query = known.refs.length > 0 ? asTyped.join(" ") : asTyped.map((word) => meant(word, vocabulary)).join(" ")
  const words = [...new Set(query.split(" "))]
  // 'Exam' isn't on its way to 'examine'.
  const isThere = topic.length === 0 || words.every((word) => vocabulary.has(word))
  const found = isThere ? lines.filter((line) => words.every((word) => line.words.includes(needle(word)))) : []
  const wanted = part ? found.filter((line) => line.book.part === part) : found
  const phrase = needle(plain(query))
  const wordForWord = wanted.filter((line) => line.words.includes(phrase))
  const rest = wanted.filter((line) => !line.words.includes(phrase))
  const isTyped = (word: string) => words.some((one) => ` ${word} `.startsWith(needle(one)))
  const atTheTop = lines.filter((line) => topic.some((ref) => isAt(line, ref)))
  const verses = [...wordForWord, ...rest].filter((line) => !atTheTop.includes(line)).slice(0, MOST)
  const hardlyAny = wordForWord.length === 0 && found.length < HARDLY_ANY
  const inOtherWords = known.sure || hardlyAny ? known.refs.flatMap((ref) => lines.find((line) => isAt(line, ref)) ?? []).filter((line) => !verses.includes(line)) : []
  // Once it's found like that, what else has a word or two in common only gets in the way.
  const near = hardlyAny && inOtherWords.length === 0 ? closest({ lines, places }, query, found) : []
  return {
    verses: verses.map((line) => toFound(line, isTyped)),
    total: { old: found.filter((line) => line.book.part === "old").length, new: found.filter((line) => line.book.part === "new").length },
    byHeart: inOtherWords.slice(0, MOST_CLOSE).map((line) => toFound(line, isTyped)),
    close: near,
    asTyped: (known.sure && topic.length === 0) || found.some((line) => line.words.includes(phrase)),
    ...(query !== asTyped.join(" ") && { instead: query }),
    ...(typed !== asked.trim() && { about: typed }),
    ...(topic.length > 0 && { topic: true }),
  }
}
