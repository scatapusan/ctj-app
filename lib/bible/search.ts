import { BOOKS, type Book } from "@/lib/bible/books"
import { byHeart } from "@/lib/bible/by-heart"
import { saysNothing, whatAbout } from "@/lib/bible/question"
import type { Ref } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { aboutTopic, isRight, TOPIC_WORDS } from "@/lib/bible/topics"
import { single } from "@/lib/plain-words"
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
  /** Verses with all of the words: the first fifty. A whole phrase comes first, and it's the Bible's own order but for the hard ones. */
  verses: Found[]
  /** How many there are altogether, in each half of the Bible. */
  total: { old: number; new: number }
  /** What people know by heart in those words, in Tagalog or from another Bible. Ours has it in others. */
  byHeart: Found[]
  /** When there are hardly any, the ones that come closest. */
  close: Found[]
  /** Some verse has what they typed, word for word. */
  asTyped: boolean
  /** One has most of it, or all of its words: 'I can do all things through Christ who strengthens me'. */
  nearly?: boolean
  /** What it looked for in place of what they typed, when that had a slip in it: 'forgiveness'. */
  instead?: string
  /** What they may have meant, when that isn't clear: 'testing' for 'texting'. It's only offered. */
  offer?: string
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
  /** Every word there is, and in how many verses. None for a topic that has another word here: 'christmas'. */
  vocabulary: Map<string, number>
}

const MOST = 50
/** With fewer than this, and none that says it word for word, they may remember it from another Bible. */
const HARDLY_ANY = 4
const MOST_CLOSE = 6
/** How much of it a verse needs. Less than this, and 'love my wifi' finds something for everyone. */
const ENOUGH = 0.3
/** And with this much of it, that's the verse. So it is when it has every word of so many. */
const MOST_OF_IT = 0.6
const HALF_A_VERSE = 5

/**
 * Stories and laws about rape, incest, violence and disease: chapters, or verses
 * of one. Whoever looks for a verse for Father's Day shouldn't see Lot's
 * daughters first, so these go behind the others. They're still counted, and
 * with fifty verses or fewer they're all there.
 */
const HARD: Record<string, (number | [chapter: number, from: number, to: number])[]> = {
  GEN: [19, 34, 38],
  EXO: [21, [22, 1, 20]],
  LEV: [12, 13, 14, 15, [18, 6, 30], [20, 9, 21], [26, 14, 39]],
  NUM: [[5, 11, 31], 25, 31],
  DEU: [[22, 13, 30], [28, 15, 68]],
  JDG: [19, 20, 21],
  "2SA": [11, 13],
  "2KI": [[6, 24, 33]],
  LAM: [2, 4],
  EZK: [16, 23],
  HOS: [1, [2, 1, 13], 9, 13],
}
const isHard = (book: string, chapter: number, n: number) =>
  HARD[book]?.some((one) => (typeof one === "number" ? one === chapter : one[0] === chapter && n >= one[1] && n <= one[2])) ?? false
/** `at` says where each of them is: the book's code, the chapter and the verse. */
export function hardOnesLast<T>(verses: T[], at: (verse: T) => [book: string, chapter: number, n: number]): T[] {
  const hard = new Set(verses.filter((verse) => isHard(...at(verse))))
  return [...verses.filter((verse) => !hard.has(verse)), ...hard]
}
const gentleFirst = (lines: Line[]) => hardOnesLast(lines, ({ book, chapter, n }) => [book.code, chapter, n])

/** Many people know a verse the way the King James has it. */
const TODAY: Record<string, string> = {
  thy: "your", thine: "your", thou: "you", thee: "you", ye: "you", unto: "to", hath: "has", doth: "does", shalt: "shall",
  honour: "honor", neighbour: "neighbor", saviour: "savior", cant: "cannot", wont: "will not",
}
/** And type it the way they chat. Not in the Bible itself: Abraham came from Ur. */
const IN_A_CHAT: Record<string, string> = { u: "you", ur: "your", luv: "love", gud: "good", teh: "the" }
/** The people in it, as they're called in a Tagalog Bible. */
const IN_ENGLISH: Record<string, string> = {
  hesus: "jesus", maria: "mary", jose: "joseph", juan: "john", pedro: "peter", pablo: "paul", mateo: "matthew", marcos: "mark", lucas: "luke",
  hudas: "judas", lazaro: "lazarus", zaqueo: "zacchaeus", esteban: "stephen", adan: "adam", eba: "eve", noe: "noah", moises: "moses", elias: "elijah",
}

/** 'Jose' is Joseph, and no slip in Joshua. */
export const isSomeone = (typed: string) => typed.trim().toLowerCase() in IN_ENGLISH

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
  // Many look for these, whether they're in it or not.
  for (const word of TOPIC_WORDS) if (!vocabulary.has(word)) vocabulary.set(word, 0)
  return { lines, places, vocabulary }
}

/** How many slips a word can have and still be the same word. 'wifi' isn't 'wife', and in five letters only two that changed places are a slip. */
const mayBeOff = (word: string) => (word.length < 5 ? 0 : word.length === 5 ? 0.9 : 1)
/** With two it may be another word: 'president' isn't 'present', and 'shepard' is 'shepherd'. */
const mayBeOffered = (word: string) => (word.length < 7 ? mayBeOff(word) : 2)

/** Letters that people take for each other, because it sounds the same: 'obediance', 'salvasion', 'wisdon'. Any other makes another word: 'hurting' isn't 'hunting'. */
const SOUND_ALIKE = ["aeiouy", "cstz", "mn", "bp"]
const another = (a: string, b: string) => (SOUND_ALIKE.some((letters) => letters.includes(a) && letters.includes(b)) ? 1 : 3)

/** Which letters are in it, a bit for each. A slip changes two of them at most, so most words needn't be looked at. */
const lettersIn = (word: string) => [...word].reduce((bits, letter) => bits | (1 << (letter.charCodeAt(0) - 97)), 0)
const apart = (a: number, b: number) => {
  let n = 0
  for (let bits = a ^ b; bits; bits &= bits - 1) n++
  return n
}

interface Meant {
  word: string
  /** What it could be, when that's another word and not a slip. */
  or?: string
}

/** The word they meant, when it isn't in the Bible and one that's nearly the same is: 'beleive', 'strenght'. Of two, the one that's there more often. */
function meant(word: string, vocabulary: Bible["vocabulary"]): Meant {
  if (IN_ENGLISH[word]) return { word: IN_ENGLISH[word] }
  const least = mayBeOffered(word)
  if (least === 0 || /\d/.test(word) || isRight(word)) return { word }
  let best: { word: string; far: number; often: number } | undefined
  let or: typeof best
  const closer = (one: NonNullable<typeof best>, than: typeof best) => !than || one.far < than.far || (one.far === than.far && one.often > than.often)
  const letters = lettersIn(word)
  for (const [other, often] of vocabulary) {
    if (other[0] !== word[0]) continue
    // It's the start of one, so they may not be done typing.
    if (often > 0 && other.startsWith(word)) return { word }
    if (Math.abs(other.length - word.length) > least || apart(letters, lettersIn(other)) > 2 * least) continue
    const maybe = { word: other, far: slips(word, other), often }
    if (maybe.far > least) continue
    if (closer(maybe, or)) or = maybe
    // Nobody hears a letter that's there twice: 'ressurection'.
    const sure = { ...maybe, far: slips(single(word), single(other), another) }
    if (sure.far <= mayBeOff(word) && closer(sure, best)) best = sure
  }
  return best ? { word: best.word } : { word, or: or?.word }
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
 * whatever is rare in the Bible counts for more. 'I feel' is rare too, but it
 * says nothing about what they feel.
 */
function closest({ lines, places }: Pick<Bible, "lines" | "places">, query: string, found: Line[]): { verses: Found[]; nearly: boolean } {
  const words = plain(query).split(" ")
  const stems = words.map(stem)
  const telling = words.filter((word) => !saysNothing(word)).map((word) => ` ${stem(word)} `)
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
  const near = [...scores]
    .filter(([i, score]) => score > most * ENOUGH && !found.includes(lines[i]) && (telling.length === 0 || telling.some((one) => lines[i].stems.includes(one))))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MOST_CLOSE)
  return {
    verses: gentleFirst(near.map(([i]) => lines[i])).map((line) => toFound(line, (word) => stems.includes(stem(word)))),
    nearly: near.length > 0 && near[0][1] > most * MOST_OF_IT,
  }
}

const isAt = ({ book, chapter, n }: Line, ref: Ref) => book.code === ref.book && chapter === ref.chapter && n === ref.verse

/** `part` is for looking in half of the Bible only. */
export async function searchBible(asked: string, part?: Book["part"]): Promise<Results> {
  if (!plain(asked)) return { verses: [], total: { old: 0, new: 0 }, byHeart: [], close: [], asTyped: false }
  bible ??= readAll()
  const { lines, places, vocabulary } = await bible
  const isVerse = (words: string) => {
    const phrase = needle(words)
    return words.includes(" ") && lines.some((line) => line.words.includes(phrase))
  }
  // 'What does the LORD require of you' is no question here, but Micah 6:8.
  const wordByWord = isVerse(plain(asked))
  const typed = wordByWord ? asked.trim() : whatAbout(asked)
  const asTyped = plain(typed).split(" ").map((word, _, all) => (!wordByWord && all.length > 1 && IN_A_CHAT[word]) || word)
  // Whoever looks in half of the Bible wants to see everything there.
  const about = (words: string, isAVerse = false) => (part ? [] : aboutTopic(words, isAVerse))
  let topic = about(typed, wordByWord)
  const heart = topic.length > 0 ? { refs: [], sure: false } : byHeart(typed)
  // Tagalog isn't English with slips in it.
  const right = asTyped.map((word): Meant => (heart.refs.length > 0 ? { word } : meant(word, vocabulary)))
  const query = right.map(({ word }) => word).join(" ")
  if (topic.length === 0 && query !== asTyped.join(" ")) topic = about(query, typed === asked.trim() && isVerse(query))
  const known = topic.length > 0 ? { refs: topic, sure: true } : heart
  const words = [...new Set(query.split(" "))]
  // 'Exam' isn't on its way to 'examine'.
  const isThere = topic.length === 0 || words.every((word) => vocabulary.get(word))
  const withAll = (these: string[]) => {
    const needles = these.map(needle)
    return lines.filter((line) => needles.every((one) => line.words.includes(one)))
  }
  const found = isThere ? withAll(words) : []
  const wanted = part ? found.filter((line) => line.book.part === part) : found
  const phrase = needle(plain(query))
  const wordForWord = wanted.filter((line) => line.words.includes(phrase))
  const rest = wanted.filter((line) => !line.words.includes(phrase))
  // In the verses about "I feel alone", nobody needs to see every "I".
  const telling = topic.length > 0 ? words.filter((word) => !saysNothing(word)) : words
  const isTyped = (word: string) => telling.some((one) => ` ${word} `.startsWith(needle(one)))
  const atTheTop = lines.filter((line) => topic.some((ref) => isAt(line, ref)))
  const verses = [...gentleFirst(wordForWord), ...gentleFirst(rest)]
    .filter((line) => !atTheTop.includes(line))
    .slice(0, MOST)
  const hardlyAny = wordForWord.length === 0 && found.length < HARDLY_ANY
  const inOtherWords = known.sure || hardlyAny ? known.refs.flatMap((ref) => lines.find((line) => isAt(line, ref)) ?? []).filter((line) => !verses.includes(line)) : []
  // Once it's found like that, what else has a word or two in common only gets in the way.
  const near = hardlyAny && inOtherWords.length === 0 ? closest({ lines, places }, query, found) : { verses: [], nearly: false }
  const offer = right.map(({ word, or }) => or ?? word).join(" ")
  const nothing = found.length + inOtherWords.length === 0
  return {
    verses: verses.map((line) => toFound(line, isTyped)),
    total: { old: found.filter((line) => line.book.part === "old").length, new: found.filter((line) => line.book.part === "new").length },
    byHeart: inOtherWords.slice(0, MOST_CLOSE).map((line) => toFound(line, isTyped)),
    close: near.verses,
    asTyped: (known.sure && topic.length === 0) || found.some((line) => line.words.includes(phrase)),
    ...((near.nearly || (hardlyAny && found.length > 0 && words.length >= HALF_A_VERSE)) && { nearly: true }),
    ...(query !== asTyped.join(" ") && { instead: query }),
    ...(nothing && offer !== query && (about(offer).length > 0 || withAll(offer.split(" ")).length > 0) && { offer }),
    ...(typed !== asked.trim() && { about: typed }),
    ...(topic.length > 0 && { topic: true }),
  }
}
