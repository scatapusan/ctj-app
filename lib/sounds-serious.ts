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
export const readPhrases = (list: string) => new Phrases(single(list).replace(/\$/g, END), SMALL)

const readLists = () => ({ themselves: readPhrases(HURTING_THEMSELVES), bySomeone: readPhrases(HURT_BY_SOMEONE), fine: readPhrases(FINE) })

type Serious = "themselves" | "by someone"

/** Its words, without what people say all the time and don't mean. */
export function telling(text: string): string[] {
  lists ??= readLists()
  return lists.fine.takenOutOf(plainly(text))
}

/** What people say in so many words. */
export function inPhrases(words: string[]): Serious | null {
  lists ??= readLists()
  if (lists.themselves.isIn(words)) return "themselves"
  return lists.bySomeone.isIn(words) ? "by someone" : null
}

/** Words that say something, without 'the' and 'po'. */
const howMany = (words: string[]) => words.filter((word) => !SMALL.has(word)).length

/**
 * How much like a serious one is enough. More, and it misses hints. Less, and
 * it stops people who only want to pass an exam. In a few words there's little to
 * go by, and "She's home now" is good news. One word doesn't hint at anything.
 */
export function enoughFor(words: string[]): number {
  const many = howMany(words)
  return many < 2 ? Infinity : many <= 4 ? 0.75 : 0.25
}
let likeness: { serious: Likeness; themselves: Likeness } | undefined

const learned = () => (likeness ??= { serious: new Likeness(LEARNED.serious), themselves: new Likeness(LEARNED.themselves) })

/** How much it's like a serious one. Below 0 it's more like the ordinary ones. */
export const likeSerious = (words: string[]) => learned().serious.of(bucketsOf(words, SMALL))

/** What they only hint at. */
function inHints(words: string[]): Serious | null {
  if (likeSerious(words) <= enoughFor(words)) return null
  return learned().themselves.of(bucketsOf(words, SMALL)) > 0 ? "themselves" : "by someone"
}

/** What sounds serious in it, in English, Tagalog and both at once: they may want to hurt themselves, or someone is hurting them. Null when nothing does. */
export function whatIsSerious(text: string): Serious | null {
  const words = telling(text)
  return inPhrases(words) ?? inHints(words)
}

export const soundsSerious = (text: string) => whatIsSerious(text) !== null
