import { LEARNED } from "@/lib/learned-likeness"
import { bucketsOf, Likeness } from "@/lib/likeness"
import { Phrases } from "@/lib/phrases"
import { END, plainly, single, SMALL } from "@/lib/plain-words"
import { FINE, HURT_BY_SOMEONE, HURTING_THEMSELVES } from "@/lib/serious-phrases"

/**
 * Whether a prayer sounds as if someone needs help today. They see where to get
 * it before their words are sent, and leaders read theirs first.
 *
 * Both sides use this: the phone before it sends, and the server because not
 * everything comes from our own page. A leader still reads every one of them,
 * and the way to the numbers is on the page whatever this says.
 */

let lists: { themselves: Phrases; bySomeone: Phrases; fine: Phrases } | undefined

/** A list of phrases, spelled the way the text is by then, with an ending for each '$'. */
export const readPhrases = (list: string) => new Phrases(asHeard(list), SMALL)
const asHeard = (list: string) => single(list).replace(/\$/g, END)

/** People type a period anywhere, so a serious phrase goes on after one. A harmless one doesn't: "I was touched by my dad. Message me." */
const WITHIN_A_SENTENCE = new Set([...SMALL].filter((word) => word !== END))
const readLists = () => ({
  themselves: readPhrases(HURTING_THEMSELVES),
  bySomeone: readPhrases(HURT_BY_SOMEONE),
  fine: new Phrases(asHeard(FINE), WITHIN_A_SENTENCE, END),
})

type Serious = "themselves" | "by someone"

/** What somebody typed, and what in it doesn't count. */
export interface Heard {
  words: string[]
  isNothing: (named: number[]) => boolean
  /** The words that no harmless phrase names. */
  rest: string[]
}

/**
 * What people say all the time and don't mean doesn't count, but only when the
 * harmless phrase names every word of the serious one. "Jesus touched me" is
 * fine. In "Jesus, my uncle touched me" the uncle is in no harmless phrase, so
 * that one is heard.
 */
export function listenTo(text: string, alsoFine?: Phrases): Heard {
  lists ??= readLists()
  const words = plainly(text)
  const fine = [...lists.fine.allIn(words), ...(alsoFine?.allIn(words) ?? [])]
  return {
    words,
    isNothing: (named) => fine.some((one) => named.every((at) => one.has(at))),
    rest: words.filter((_, at) => !fine.some((one) => one.has(at))),
  }
}

/** What people say in so many words. */
export function inPhrases({ words, isNothing }: Heard): Serious | null {
  lists ??= readLists()
  if (lists.themselves.isIn(words, isNothing)) return "themselves"
  return lists.bySomeone.isIn(words, isNothing) ? "by someone" : null
}

/** Words that say something, without 'the' and 'po'. */
const howMany = (words: string[]) => words.filter((word) => !SMALL.has(word)).length

/** "I was touched by our leader's testimony" leaves "I was". With fewer words than this beside something harmless, there's no hint at anything else. */
const SAYS_MORE = 3

/**
 * How much like a serious one is enough. More, and it misses hints. Less, and
 * it stops people who only want to pass an exam. In a few words there's little to
 * go by, and "She's home now" is good news. One word doesn't hint at anything.
 */
export function enoughFor({ words, rest }: Pick<Heard, "words" | "rest">): number {
  const many = howMany(rest)
  if (many < (rest.length < words.length ? SAYS_MORE : 2)) return Infinity
  return many <= 4 ? 1 : 0.5
}
let likeness: { serious: Likeness; themselves: Likeness } | undefined

const learned = () => (likeness ??= { serious: new Likeness(LEARNED.serious), themselves: new Likeness(LEARNED.themselves) })

/** How much it's like a serious one. Below 0 it's more like the ordinary ones. */
export const likeSerious = (words: string[]) => learned().serious.of(bucketsOf(words, SMALL))

/** What they only hint at. */
function inHints(heard: Heard): Serious | null {
  if (likeSerious(heard.rest) <= enoughFor(heard)) return null
  return learned().themselves.of(bucketsOf(heard.rest, SMALL)) > 0 ? "themselves" : "by someone"
}

/** What sounds serious in it, in English, Tagalog and both at once: they may want to hurt themselves, or someone is hurting them. Null when nothing does. */
export function whatIsSerious(text: string): Serious | null {
  const heard = listenTo(text)
  return inPhrases(heard) ?? inHints(heard)
}

export const soundsSerious = (text: string) => whatIsSerious(text) !== null
