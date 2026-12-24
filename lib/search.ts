/**
 * Finding someone by name while a queue waits.
 *
 * Each typed word has to START a word in the name: "be san" finds Bea Santiago,
 * and "an" doesn't drag in everyone called Juan. Capitals and accents don't
 * matter, ñ is n, and "delacruz", "dela cruz" and "DelaCruz" are one surname.
 */

/** Lower case, no accents, no punctuation, words apart. */
export function fold(text: string): string {
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export interface Named {
  firstName: string
  lastName: string
  nickname?: string | null
}

const wordsOf = new WeakMap<object, string[][]>()

/** What people actually call them first, then the full name. */
function names(person: Named): string[][] {
  let cached = wordsOf.get(person)
  if (!cached) {
    cached = [fold(person.nickname ?? ""), fold(`${person.firstName} ${person.lastName}`)].map((name) =>
      name.split(" ").filter(Boolean),
    )
    wordsOf.set(person, cached)
  }
  return cached
}

/**
 * The people who match, best first: a nickname or first name that starts with
 * what was typed comes before a surname that does. No query, no change.
 */
export function searchPeople<T extends Named>(people: T[], query: string): T[] {
  const typed = fold(query).split(" ").filter(Boolean)
  if (typed.length === 0) return people
  const run = typed.join("")

  const rank = (person: T): number => {
    const [nick, full] = names(person)
    const words = [...nick, ...full]
    const everyWord = typed.every((word) => words.some((own) => own.startsWith(word)))
    // "delacruz" typed as one word, whatever way it was saved.
    const asOneWord = [nick, full].some((name) => name.some((_, i) => name.slice(i).join("").startsWith(run)))
    if (!everyWord && !asOneWord) return -1
    return nick[0]?.startsWith(typed[0]) || full[0]?.startsWith(typed[0]) ? 0 : 1
  }

  return people
    .map((person) => ({ person, rank: rank(person) }))
    .filter((match) => match.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .map((match) => match.person)
}
