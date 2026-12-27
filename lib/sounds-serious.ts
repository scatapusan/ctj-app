import { LEARNED } from "@/lib/learned-likeness"
import { bucketsOf, Likeness } from "@/lib/likeness"
import { Phrases } from "@/lib/phrases"
import { END, plainly, pulledTogether, single, SMALL } from "@/lib/plain-words"
import { AND_THEN, BACK_THEN, CLOSE, FAR_AWAY, FINE, HURT_BY_SOMEONE, HURTING_THEMSELVES, IN_A_HOSPITAL, IN_DANGER, LONG_AGO, NOT_YET, SAFE_NOW, SICK_OR_HURT } from "@/lib/serious-phrases"

/**
 * Whether a prayer sounds as if someone needs help today. They see where to get
 * it before their words are sent, and leaders read theirs first.
 *
 * Both sides use this: the phone before it sends, and the server because not
 * everything comes from our own page. A leader still reads every one of them,
 * and the way to the numbers is on the page whatever this says.
 */

let lists: ReturnType<typeof readLists> | undefined

/** A list of phrases, spelled the way the text is by then, with an ending for each '$'. */
export const readPhrases = (list: string) => new Phrases(asHeard(list), SMALL)
const asHeard = (list: string) => single(list).replace(/\$/g, END)

/** People type a period anywhere, so a serious phrase goes on after one. A harmless one doesn't: "I was touched by my dad. Message me." */
const WITHIN_A_SENTENCE = new Set([...SMALL].filter((word) => word !== END))
const readLists = () => ({
  sickOrHurt: readPhrases(SICK_OR_HURT),
  inDanger: readPhrases(IN_DANGER),
  inAHospital: readPhrases(IN_A_HOSPITAL),
  safeNow: readPhrases(SAFE_NOW),
  farAway: readPhrases(FAR_AWAY),
  longAgo: readPhrases(LONG_AGO),
  themselves: readPhrases(HURTING_THEMSELVES),
  bySomeone: readPhrases(HURT_BY_SOMEONE),
  fine: new Phrases(asHeard(FINE), WITHIN_A_SENTENCE, END),
})

type Serious = "themselves" | "by someone"

interface Stretch {
  words: string[]
  /** The words that no harmless phrase names. */
  rest: string[]
}

/** What somebody typed, and what in it doesn't count. */
export interface Heard extends Stretch {
  isNothing: (named: number[]) => boolean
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

const [close, notYet, backThen, andThen] = [CLOSE, NOT_YET, BACK_THEN, AND_THEN].map((words) => new Set(words.split(" ").map(single)))
/** So many words apart, two things are still about the same person. */
const CLOSE_BY = 8

/**
 * Somebody's life is in danger this minute, whoever did it. What's said last is
 * how it is: "hindi makahinga si Lolo kagabi, okay na siya ngayon" is over, and
 * "nakauwi na siya, pero di na makahinga" isn't.
 */
function isRightNow({ words, isNothing }: Heard): boolean {
  lists ??= readLists()
  const places = (list: Phrases) => list.allIn(words).map((one) => ({ from: Math.min(...one), to: Math.max(...one) }))
  const has = (these: Set<string>, from: number, to: number) => words.slice(Math.max(from, 0), Math.max(to, 0)).some((word) => these.has(word))
  const safe = places(lists.safeNow)
  const inAHospital = places(lists.inAHospital).filter(({ to }) => !has(backThen, to + 1, to + 3))
  const longAgo = places(lists.longAgo)
  const far = has(close, 0, words.length) ? [] : places(lists.farAway)
  /** What the danger names, and what makes it all right. */
  const isOver = (named: number[], { hospital }: { hospital: boolean }) => {
    const [first, last] = [Math.min(...named), Math.max(...named)]
    const isNear = ({ from, to }: { from: number; to: number }) => from - last <= CLOSE_BY && first - to <= CLOSE_BY
    return (
      safe.some((one) => isNear(one) && one.from > last && !has(notYet, Math.max(one.from - 3, last + 1), one.from)) ||
      (hospital && inAHospital.some((one) => isNear(one) && !has(andThen, one.to + 1, first))) ||
      longAgo.some((one) => isNear(one) && !has(andThen, one.to + 1, first)) ||
      far.some(isNear)
    )
  }
  return (
    lists.inDanger.isIn(words, (named) => isNothing(named) || isOver(named, { hospital: false })) ||
    lists.sickOrHurt.isIn(words, (named) => isNothing(named) || isOver(named, { hospital: true }))
  )
}
export function isLifeOrDeath(text: string): boolean {
  const heard = listenTo(text)
  return isRightNow(heard) || (onlyAsksForHelp(heard) && heard.words.some((word) => RIGHT_AWAY.has(word)))
}

/** What people say in so many words. */
export function inPhrases(heard: Heard): Serious | null {
  lists ??= readLists()
  // 911 has to be on top, also when it's somebody who took all of the pills.
  if (isRightNow(heard)) return "by someone"
  const { words, isNothing } = heard
  if (lists.themselves.isIn(words, isNothing)) return "themselves"
  return lists.bySomeone.isIn(words, isNothing) ? "by someone" : null
}

/** Words that say something, without 'na' and 'po', and without a letter by itself: 'A B A C' are grades. */
const howMany = (words: string[]) => words.filter((word) => !SMALL.has(word) && (word.length > 1 || word === "i")).length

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
  return many <= 4 ? 1.25 : 0.75
}
let likeness: { serious: Likeness; themselves: Likeness } | undefined

const learned = () => (likeness ??= { serious: new Likeness(LEARNED.serious), themselves: new Likeness(LEARNED.themselves) })

/** How much it's like a serious one. Below 0 it's more like the ordinary ones. */
export const likeSerious = (words: string[]) => learned().serious.of(bucketsOf(words, SMALL))

/** Many write without a period. Then it's this many telling words at a time, and the next stretch begins a few further. */
const [AT_A_TIME, FURTHER] = [16, 5]

/**
 * Each sentence by itself. "Thank you Lord for today, please bless my exam" says
 * so much that's ordinary, that the one line in between would go unheard.
 */
function stretchesOf({ words, isNothing }: Heard): Stretch[] {
  const stretches: Stretch[] = []
  const add = (from: number, to: number) => {
    const part = words.slice(from, to)
    // It has learned from whole prayers, and those have an end.
    stretches.push({ words: [...part, END], rest: [...part.filter((_, i) => !isNothing([from + i])), END] })
  }
  let from = 0
  words.forEach((word, at) => {
    if (word !== END) return
    const telling = words.flatMap((one, i) => (i >= from && i < at && !SMALL.has(one) ? i : []))
    if (telling.length <= AT_A_TIME) add(from, at)
    else for (let i = 0; i < telling.length - AT_A_TIME + FURTHER; i += FURTHER) {
      const last = Math.min(i + AT_A_TIME, telling.length) - 1
      add(telling[last - AT_A_TIME + 1], telling[last] + 1)
    }
    from = at + 1
  })
  return stretches
}

/** A sentence has less in it to go by than all of it together, so it has to be more like one. */
const MORE_FOR_A_STRETCH = 0.75

/** What they only hint at. */
function inHints(heard: Heard): Serious | null {
  const isEnough = (part: Stretch, more = 0) => likeSerious(part.rest) > enoughFor(part) + more
  const part = isEnough(heard) ? heard : stretchesOf(heard).find((one) => isEnough(one, MORE_FOR_A_STRETCH))
  if (!part) return null
  return learned().themselves.of(bucketsOf(part.rest, SMALL)) > 0 ? "themselves" : "by someone"
}

const RIGHT_AWAY = new Set("sos emergency 911 ambulansya ambulance rescue".split(" "))
const HELP = new Set([..."help tulong tulungan saklolo".split(" "), ...RIGHT_AWAY])
const AND_NOBODY = new Set("i me my us we need needs want please pls plz lord god jesus panginoon diyos someone somebody anyone anybody now asap urgent right send call may tumawag niyo kayo mo ako kami kailangan ko namin ng an a".split(" ").map(single))
/** "Help me please", and nothing else. In front of an exam, people say what for. */
export const onlyAsksForHelp = ({ words }: Pick<Heard, "words">) => words.some((word) => HELP.has(word)) && words.every((word) => HELP.has(word) || AND_NOBODY.has(word) || SMALL.has(word))

function hear(text: string): Serious | null {
  const heard = listenTo(text)
  return inPhrases(heard) ?? inHints(heard) ?? (onlyAsksForHelp(heard) ? "by someone" : null)
}

/** What sounds serious in it, in English, Tagalog and both at once: they may want to hurt themselves, or someone is hurting them. Null when nothing does. */
export function whatIsSerious(text: string): Serious | null {
  const together = pulledTogether(text)
  return hear(text) ?? (together === text ? null : hear(together))
}

export const soundsSerious = (text: string) => whatIsSerious(text) !== null
