import type { DisciplePerson } from "@/lib/api-types"
import { fold, type Named } from "@/lib/search"

/**
 * Finding who someone meant when they typed a name on their profile: "Ate
 * Hannah", "kuya pao", "Hannah P.", "Paolo Marasigan ". A leader still says yes.
 */

const TITLES = new Set("ate kuya ka tito tita ptr pastor pastora pas bro sis sir maam mam coach mr ms mrs lola lolo nanay tatay".split(" "))

const wordsIn = (text: string) =>
  fold(text.replace(/['’]/g, ""))
    .split(" ")
    .filter((word) => word && !TITLES.has(word))

/** An answer, but nobody's name: "none yet", "wala pa po". */
const NOBODY = /^\W*(?:none|no ?one|nobody|not yet|no (?:discipler|lifeline)|wala|(?:hin)?di pa)\b|^(?:no|na)\W*$/i

/** Names in a list, however it was typed: on lines, with commas, "at", "and" or numbers. Empty when it says there's nobody. */
export function splitNames(text: string): string[] {
  return text
    .replace(/\bn\/a\b/gi, "none")
    .split(/[\n,;&/]+|\s(?:and|at|tsaka)\s|\s\d+[.)]\s*/i)
    .map((name) => name.replace(/^[\s\-•*.]*(?:\d+[.)])?[\s\-•*.]*|[\s\-•*]+$/g, ""))
    .filter((name) => /[a-zñ]{2}/i.test(name) && !NOBODY.test(name))
}

/** Without what people put around a name: "Bea Santiago (core)", "Ate Bea - Concepcion", "si Ate Bea po". */
const bare = (typed: string) =>
  typed
    .replace(/[([].*?(?:[)\]]|$)/g, " ")
    .replace(/\s[-–—].*|[-–—]\s.*/, "")
    .replace(/^\s*(?:si|sina|kay)\s|\s(?:po|yet)\W*$/gi, "")

/** One letter wrong, missing, extra, or swapped with its neighbor. Short names have to be right. */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 5) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (word: string, skip: number) => word.slice(i + skip)
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2)
  return swapped || rest(a, 1) === rest(b, 1) || rest(a, 0) === rest(b, 1) || rest(a, 1) === rest(b, 0)
}

const known = new WeakMap<Named, { first: string[]; last: string; nick: string }>()

/** A hundred typed names against everyone on file is a lot of tidying, so each person's own name is tidied once. */
function namesOf(person: Named) {
  let names = known.get(person)
  if (!names) {
    names = { first: wordsIn(person.firstName), last: wordsIn(person.lastName).join(""), nick: wordsIn(person.nickname ?? "").join("") }
    known.set(person, names)
  }
  return names
}

/** 0 is not them at all. The higher, the surer. */
function likeness(typed: string[], person: Named): number {
  const { first, last, nick } = namesOf(person)
  const [called, ...rest] = typed
  const given = first.join("")
  const surname = rest.join("")

  const all = typed.join("")
  if (all === given + last || (nick && all === nick + last)) return 5
  if (all === given && first.length > 1) return 4

  const exact = called === first[0] || called === given || called === nick
  const close = !exact && [first[0] ?? "", nick].some((name) => oneLetterApart(called, name) || (called.length >= 3 && name.startsWith(called)))
  if (!exact && !close) return 0
  if (rest.length === 0) return exact ? 2 : 1
  // "Hannah P." and "Mary Grace P.", where a second name may come first.
  const end = rest.at(-1)!
  const sameSurname = surname === last || last.endsWith(end) || oneLetterApart(surname, last)
  if (sameSurname && end.length > 1) return exact ? 4 : 3
  if (end.length === 1 && last.startsWith(end)) return exact ? 3 : 1
  return 0
}

export interface NameMatch<T> {
  /** The likeliest first. Empty when nobody on file fits. */
  people: T[]
  /** There's one good answer, so it can be offered as is. */
  sure: boolean
}

export function matchName<T extends Named>(typed: string, people: T[]): NameMatch<T> {
  const whole = matchWords(wordsIn(typed), people)
  return whole.people.length > 0 ? whole : matchWords(wordsIn(bare(typed)), people)
}

function matchWords<T extends Named>(words: string[], people: T[]): NameMatch<T> {
  if (words.length === 0) return { people: [], sure: false }
  const scored = people
    .map((person) => ({ person, score: likeness(words, person) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
  const [best, next] = scored
  return {
    people: scored.map(({ person }) => person),
    sure: best !== undefined && best.score >= 2 && best.score > (next?.score ?? 0),
  }
}

/** Whether it has someone's name in it somewhere: "my cousin Paolo", "P. Marasigan". */
function mentions(typed: string, person: Named): boolean {
  const { first, last, nick } = namesOf(person)
  const words = wordsIn(typed)
  return words.includes(first[0]) || words.includes(nick) || words.filter((word) => word.length > 1).join("") === last
}

/**
 * Who somebody typed that they hope to disciple, as `reader` may see it. Nobody is
 * told that someone hopes to disciple them, and leaders are somebody's hope too.
 * So every name that could be the reader's own is left out, unless it's surely
 * somebody else on file. Null when there are none, or none are left.
 */
export function hopesToShow(text: string | null, reader: Named, everyone: Named[]): string | null {
  const couldBeReader = (name: string) => matchName(name, [reader]).people.length > 0 || (mentions(name, reader) && !matchName(name, everyone).sure)
  return splitNames(text ?? "").filter((name) => !couldBeReader(name)).join("\n") || null
}

/** The boxes on a profile where people typed names. Two of them hold a list. */
export type NameBox = keyof DisciplePerson["wrote"]

/**
 * What a box says once this name is off it, or back on it. What else is in a list
 * stays, and so does whatever somebody has typed there since.
 */
export function retyped(box: NameBox, text: string | null, name: string, there: boolean): string | null {
  if (box === "discipler" || box === "lifelineLeader") return there ? text || name : text?.trim() === name ? null : text
  const others = splitNames(text ?? "").filter((one) => one !== name)
  return [...others, ...(there ? [name] : [])].join("\n") || null
}
