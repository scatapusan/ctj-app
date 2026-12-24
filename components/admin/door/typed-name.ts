/** Where a Filipino surname of two or three words begins. */
const SURNAME_STARTS = new Set(["de", "del", "dela", "delos", "delas", "san", "sta", "sto", "santa", "santo"])

/**
 * What was typed into the search, as a first and last name for the new-face
 * form: 'juan carlo dela cruz' is Juan Carlo, Dela Cruz. A guess, in fields the
 * leader can see and fix.
 */
export function typedName(text: string): { first: string; last: string } {
  const words = text
    .replace(/[^\p{L}\p{M}'’.\- ]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => (word === word.toLowerCase() ? word[0].toUpperCase() + word.slice(1) : word))
  if (words.length < 2) return { first: words[0] ?? "", last: "" }
  const start = words.findIndex((word, i) => i > 0 && SURNAME_STARTS.has(word.toLowerCase().replace(/\.$/, "")))
  // 'Ana San' is still being typed, but San is where the surname starts either way.
  const cut = start === -1 ? words.length - 1 : start
  return { first: words.slice(0, cut).join(" "), last: words.slice(cut).join(" ") }
}
