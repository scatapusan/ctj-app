import { BOOKS, type Book } from "@/lib/bible/books"
import { byHeart } from "@/lib/bible/by-heart"
import { nearest } from "@/lib/bible/nearest"
import { saysNothing } from "@/lib/bible/question"
import type { Ref } from "@/lib/bible/refs"
import { HARDLY_ANY, hardOnesLast, howOftenInEnglish, MOST, MOST_CLOSE, type Found, type Results } from "@/lib/bible/search"
import { readChapter } from "@/lib/bible/text"
import { isRight } from "@/lib/bible/topics"
import { TAGALOG } from "@/lib/bible/versions"
import { single } from "@/lib/plain-words"
import { slips } from "@/lib/slips"

/**
 * Finding a verse by Tagalog words, in our Tagalog Bible. Server only: like the
 * English search, it keeps all of it in memory.
 *
 * It isn't English with other words. Most of what a word gets comes in front of
 * it: 'takot' is in 'natatakot'. A stroke joins words that people type in one
 * piece or in two: 'pag-ibig'. And in a chat all of it is shorter: 'wag',
 * 'sayo', 'akoy'.
 */
interface Line {
  book: Book
  chapter: number
  n: number
  /** The last one, when it tells two or more of them together. */
  to: number
  text: string
  /** ' huwag kang matakot dahil ako ay kasama mo ' */
  words: string
}
interface Tagalog {
  lines: Line[]
  /** Every word there is, and in how many verses. */
  vocabulary: Map<string, number>
  /** What a stroke joins, without it: 'pagibig', 'arawaraw'. */
  joined: Set<string>
  /** The words of each verse, loosely. Only made when somebody needs them. */
  loose?: string[]
}

/** A word, with its strokes and apostrophes. One may stand in front: 'yan. */
const WORD = /(['’ʼ]?[\p{L}\p{N}](?:[\p{L}\p{N}'’ʼ-]*[\p{L}\p{N}])?)/u

/** One way for each word that's written in several. */
const SPELLED: [RegExp, string][] = [
  [/^n?'?yung$/, "ang"], [/^nang$/, "ng"], [/^lamang$/, "lang"], [/^'?di$/, "hindi"], [/^hu?wag$|^wag$/, "huwag"],
  [/^'(y[oa]n|yo(?:ng)?|to)$/, "i$1"], [/^y[ou]n$/, "iyon"], [/^yan$/, "iyan"], [/^r(in|aw|ito|oon|iyan)$/, "d$1"], [/^d'?yan$/, "diyan"], [/^dun$/, "doon"], [/^gan'?[ou]'?n$/, "ganoon"],
  [/^sa'?(yo(?:ng)?)$/, "sa i$1"], [/^sa'?(king?)$/, "sa a$1"], [/^sa(kanya|kanila|inyo|atin|amin)$/, "sa $1"], [/^satin$/, "sa atin"], [/^samin$/, "sa amin"],
  [/^([ns])'?ya(ng)?$/, "$1iya$2"], [/^n'?i?yo(ng)?$/, "ninyo$1"], [/^n'yoy$/, "ninyo ay"],
  [/^dios/, "diyos"], [/cristo/, "kristo"], [/^jesu/, "hesu"], [/^kapuwa/, "kapwa"], [/^kaniya/, "kanya"], [/^sanglibutan/, "sanlibutan"], [/^pwede/, "puwede"], [/^me?ron(g)?$/, "mayroon$1"],
]
/** 'Ngayon ay' loses its n when it's 'ngayo’y'. */
const LOST_ITS_N = /^(ngayo|nama|kailanma|noo|gayo|doo|roo|ganoo|minsa|nati|nami|aki)$/

const seen = new Map<string, string>()
/** The same whatever way it's written: siya'y and siya ay, sa'yo and sa iyo, n'yo and ninyo, Jesus and Hesus. */
function plainly(word: string): string {
  const before = seen.get(word)
  if (before !== undefined) return before
  let plain = word
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’ʼ]/g, "'")
  for (const [written, usual] of SPELLED) plain = plain.replace(written, usual)
  plain = plain
    .replace(/^(.*[aeiou])'([yt])$/, (_, start: string, end: string) => `${start}${LOST_ITS_N.test(start) ? "n" : ""} ${end === "y" ? "ay" : "at"}`)
    .replace(/['-]/g, "")
  // Not every word that anybody ever types.
  if (seen.size < 40_000) seen.set(word, plain)
  return plain
}
const wordsIn = (text: string) => text.split(WORD).filter((_, i) => i % 2 === 1)

let bible: Promise<Tagalog> | undefined

async function readAll(): Promise<Tagalog> {
  const lines: Line[] = []
  const vocabulary = new Map<string, number>()
  const joined = new Set<string>()
  for (const book of BOOKS) {
    for (let chapter = 1; chapter <= book.chapters; chapter++) {
      for (const { n, to = n, text } of (await readChapter(book, chapter, TAGALOG))!.verses) {
        const written = wordsIn(text)
        const words = written.map(plainly).join(" ")
        lines.push({ book, chapter, n, to, text, words: ` ${words} ` })
        for (const word of new Set(words.split(" "))) vocabulary.set(word, (vocabulary.get(word) ?? 0) + 1)
        for (const word of written) if (word.includes("-")) joined.add(plainly(word))
      }
    }
  }
  return { lines, vocabulary, joined }
}

/** What only those say who type it. In this Bible He's 'ang Panginoon', and not 'si Lord'. */
const TYPED: Record<string, string> = { lord: "panginoon", yahweh: "panginoon", yahwe: "panginoon", jehovah: "panginoon", jehova: "panginoon", god: "diyos", christ: "kristo" }
const TOGETHER: [RegExp, string][] = [
  [/\bsi panginoon\b/g, "ang panginoon"], [/\bni panginoon\b/g, "ng panginoon"], [/\bkay panginoon\b/g, "sa panginoon"],
  [/\bespiritu santo\b/g, "banal na espiritu"], [/\bhesus kristo\b/g, "hesukristo"],
]

/** What they typed, in this Bible's words: 'wag ka matakot', 'pag ibig', 'akoy'. */
function asWritten(typed: string, { vocabulary, joined }: Tagalog): string[] {
  const words: string[] = []
  for (const one of wordsIn(typed).flatMap((word) => plainly(word).split(" "))) {
    const word = TYPED[one] ?? one
    const before = words.at(-1)
    const [, start, end] = /^(.+)([yt])$/.exec(word) ?? []
    if (before && joined.has(before + word)) words[words.length - 1] = before + word
    else if (start && !vocabulary.has(word) && vocabulary.has(start)) words.push(start, end === "y" ? "ay" : "at")
    else words.push(word)
  }
  return TOGETHER.reduce((text, [said, written]) => text.replace(said, written), words.join(" ")).split(" ")
}

/** Tagalog that's in no Bible, and that many look for. The topics know what to show for it. */
const NOT_IN_IT = new Set(
  ("pagdududa kaba nadedepress pagpapatiwakal lamay grasya ebanghelyo magdasal nagdadasal kabaitan barkada jowa magjowa pagjojowa estudyante sugal binyag pasko magpalaglag nagpalaglag magmura chismis marites " +
    "yosi adik bisyo ospital operasyon diskarte sweldo tadhana gigil tampo").split(" "),
)
/** So many times more often in the one than in the other, and it's that one's word: Anak is also a giant in the English Bible. */
const FAR_MORE = 10
/** A word that's in this many English verses is English. Most of what's typed here is, and that needs no other Bible. */
const PLAIN_ENGLISH = 100

/**
 * Whether it's Tagalog: more of its words are only in the Tagalog Bible than only
 * in the English one. `slip` is for when there's nothing like it in English. Then
 * 'kapayapan' may be a Tagalog word with a letter too few.
 */
export async function isTagalog(typed: string, slip = false): Promise<boolean> {
  const words = wordsIn(typed)
  const inEnglish = await howOftenInEnglish(words)
  if (inEnglish.every((often) => often >= PLAIN_ENGLISH)) return false
  const all = await (bible ??= readAll())
  const often = (word: string) => all.vocabulary.get(word) ?? 0
  const isOnlyEnglish = words.map((word, i) => inEnglish[i] > 0 && inEnglish[i] >= FAR_MORE * Math.min(...plainly(word).split(" ").map(often)))
  const written = asWritten(typed, all)
  const writtenInEnglish = await howOftenInEnglish(written)
  const isOnlyTagalog = written.map((word, i) => {
    if (NOT_IN_IT.has(word)) return true
    if (often(word) > 0) return often(word) >= FAR_MORE * writtenInEnglish[i]
    return writtenInEnglish[i] === 0 && (isInside(word, all) || (slip && meant(word, all) !== word))
  })
  return isOnlyTagalog.filter(Boolean).length > isOnlyEnglish.filter(Boolean).length
}

/** They say nothing about which verse it is. */
const SMALL = new Set("at aking ating aming iyong inyong akin atin amin iyo inyo ninyo ito iyon iyan ba nga man".split(" "))
const isSmall = (word: string) => saysNothing(word) || SMALL.has(word)

/** Longer than this, a word may be inside of another one: 'takot' in 'natatakot'. But 'anak' isn't looked for in 'panakip'. */
const SHORT = 4
/** One that's everywhere needs no more than itself: 'diyos' isn't looked for in 'diyos-diyosan', nor 'aking' in 'pakinggan'. */
const EVERYWHERE = 1000
/**
 * What may come behind it. 'Ama' is also 'amang' and 'puso' is 'pusong', in front of
 * the word that says which one, and 'mahal' is in 'mahalin'. But 'mahalaga' is another
 * word, and a 'kasal' isn't a 'kasalanan'.
 */
const itself = (words: string) => `${words}${words.split(" ").at(-1)!.length > SHORT ? "(?:h?[ai]n)?" : ""}(?:n?g)?`
const holds = (word: string, { vocabulary }: Tagalog) => new RegExp(`${word.length > SHORT && (vocabulary.get(word) ?? 0) < EVERYWHERE ? "" : " "}${itself(word)} `)

/** 'Patawad' isn't a word in it by itself, but it's in 'magpatawad'. */
const isInside = (word: string, { vocabulary }: Tagalog) => word.length > SHORT && [...vocabulary.keys()].some((other) => other.includes(word))

/** What many spell in two ways: 'lalake' and 'lalaki'. Any other letter makes another word: 'grasya' isn't 'Gresya'. */
const SOUND_ALIKE = ["ei", "ou"]
const another = (a: string, b: string) => (SOUND_ALIKE.some((letters) => letters.includes(a) && letters.includes(b)) ? 1 : 3)

/** The word they meant, when it's nowhere and one that's nearly the same is: 'pananamplataya'. */
function meant(word: string, all: Tagalog): string {
  if (word.length <= SHORT + 1 || /\d/.test(word) || isRight(word) || isInside(word, all)) return word
  let best: { word: string; often: number } | undefined
  for (const [other, often] of all.vocabulary) {
    if (other[0] !== word[0] || Math.abs(other.length - word.length) > 1 || (best && best.often >= often)) continue
    if (slips(single(word), single(other), another) <= 1) best = { word: other, often }
  }
  return best?.word ?? word
}

/** The part that comes twice, for what somebody will do or is doing: 'magnanakaw' is 'magnakaw', and 'natatakot' is 'natakot'. */
const loosely = (words: string) => words.replace(/([bcdfghjklmnpqrstvwxyz]?[aeiou])\1/g, "$1")

/** What they typed, to look for: all of it, and the words of it that say something. */
interface Wanted {
  words: string[]
  telling: string[]
  /** How a word of the Bible is compared with those. */
  as: (word: string) => string
}

/** The verse, cut up so that what they typed is marked: all of it in one piece, or else each of the words. */
function toFound({ book, chapter, n, to, text }: Line, { words: typed, telling, as }: Wanted, all: Tagalog): Found {
  const parts = text.split(WORD)
  const words = parts.flatMap((part, at) => (at % 2 === 1 ? plainly(part).split(" ").map((word) => ({ word: as(word), at })) : []))
  const marked = new Set<number>()
  const last = typed.length - 1
  const ends = new RegExp(`^${itself(typed[last])}$`)
  words.forEach((_, from) => {
    const isHere = typed.every((one, i) => (i < last ? words[from + i]?.word === one : ends.test(words[from + i]?.word ?? "")))
    if (isHere) for (let at = words[from].at; at <= words[from + last].at; at++) marked.add(at)
  })
  if (marked.size === 0) {
    const looksFor = telling.map((word) => holds(word, all))
    for (const { word, at } of words) if (looksFor.some((one) => one.test(` ${word} `))) marked.add(at)
    // The space between two of them belongs to them.
    parts.forEach((part, at) => part === " " && marked.has(at - 1) && marked.has(at + 1) && marked.add(at))
  }
  const pieces: Found["pieces"] = []
  parts.forEach((part, at) => {
    if (part === "") return
    const before = pieces.at(-1)
    if (before?.marked === marked.has(at)) before.text += part
    else pieces.push({ text: part, marked: marked.has(at) })
  })
  return { ref: { book: book.code, chapter, verse: n, toChapter: chapter, toVerse: to }, version: TAGALOG, pieces }
}

const gentleFirst = (lines: Line[]) => hardOnesLast(lines, ({ book, chapter, n }) => [book.code, chapter, n])

interface Asked {
  part?: Book["part"]
  /** Many look for this, so these are a few verses about it. The first search knows. */
  topic?: Ref[]
}

/** The verses with these words in our Tagalog Bible: the same as what an English search finds in the first one. */
export async function searchTagalog(asked: string, { part, topic }: Asked = {}): Promise<Results> {
  const all = await (bible ??= readAll())
  const typed = asWritten(asked, all)
  const words = typed.map((word) => (isSmall(word) ? word : meant(word, all)))
  const instead = words.some((word, i) => word !== typed[i])
  const telling = [...new Set(words.filter((word) => !isSmall(word)))]
  const phrase = words.join(" ")

  const wanted: Wanted = { words, telling, as: (word) => word }

  // Just like that, then nearly so, and then with all of its words in any order.
  const nearlySo = new RegExp(` ${itself(phrase)} `)
  const each = words.map((word) => holds(word, all))
  const ways = [(line: Line) => line.words.includes(` ${phrase} `), (line: Line) => nearlySo.test(line.words), (line: Line) => each.every((one) => one.test(line.words))]
  const those: Line[][] = ways.map(() => [])
  for (const line of all.lines) {
    const way = ways.findIndex((isIt) => isIt(line))
    if (way >= 0) those[way].push(line)
  }
  const found = those.flat()
  const asTyped = !instead && those[0].length + those[1].length > 0

  const isAt = ({ book, chapter, n, to }: Line, ref: Ref) => book.code === ref.book && chapter === ref.chapter && n <= ref.verse! && ref.verse! <= to
  // What they know by heart may be from another Bible.
  const refs = part ? [] : (topic ?? byHeart(phrase).refs)
  const atTheTop = refs.flatMap((ref) => all.lines.find((line) => isAt(line, ref)) ?? []).slice(0, MOST_CLOSE)
  const verses = those.flatMap(gentleFirst).filter((line) => (!part || line.book.part === part) && !atTheTop.includes(line))
  const hardlyAny = !asTyped && found.length < HARDLY_ANY && atTheTop.length === 0
  const { close, nearly } = hardlyAny ? closest(all, wanted, found) : { close: [], nearly: false }

  const show = (line: Line) => toFound(line, wanted, all)
  return {
    verses: verses.slice(0, MOST).map(show),
    total: { old: found.filter((line) => line.book.part === "old").length, new: found.filter((line) => line.book.part === "new").length },
    byHeart: atTheTop.map(show),
    close,
    asTyped,
    ...(nearly && { nearly }),
    ...(instead && { instead: phrase }),
    ...(topic && { topic: true }),
  }
}

/** The verses that come closest, of those that aren't found yet. Loosely all of it, then loosely all the words that say something, and then whatever has the most of them. */
function closest(all: Tagalog, { words, telling }: Wanted, found: Line[]): { close: Found[]; nearly: boolean } {
  const loose = (all.loose ??= all.lines.map((line) => loosely(line.words)))
  const wanted: Wanted = { words: words.map(loosely), telling: telling.map(loosely), as: loosely }
  const phrase = new RegExp(` ${itself(wanted.words.join(" "))} `)
  const each = wanted.telling.map((word) => holds(word, all))
  const isNew = (i: number) => !found.includes(all.lines[i])
  const inPlaces = (isIt: (line: string) => boolean) => loose.flatMap((line, i) => (isIt(line) && isNew(i) ? [i] : []))
  const same = inPlaces((line) => phrase.test(line))
  const others = telling.length > 1 ? inPlaces((line) => each.every((one) => one.test(line))).filter((i) => !same.includes(i)) : []
  const having = (word: string) => loose.flatMap((line, i) => (line.includes(` ${word} `) ? [i] : []))
  const near = nearest(loose, having, { ...wanted, most: MOST_CLOSE, found: (i) => !isNew(i) || same.includes(i) || others.includes(i) })
  const inOrder = [same, others, near.at].flatMap((some) => gentleFirst(some.map((i) => all.lines[i])))
  return { close: inOrder.slice(0, MOST_CLOSE).map((line) => toFound(line, wanted, all)), nearly: near.nearly || same.length + others.length > 0 }
}
