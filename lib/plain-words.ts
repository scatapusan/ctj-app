/**
 * What people type in a prayer, brought back to plain words, so that "D n q
 * kyaaa" and "Hindi ko na kaya" are the same.
 */

/** One letter for a doubled one, so that "bully", "buly" and "mamatayyy" are what they are. */
export const single = (word: string) => word.replace(/([a-z])\1+/g, "$1")

/** They come in between anywhere, and say little by themselves. */
const SMALL_WORDS = "na ng po pong opo lang lamang talaga din rin nga pa naman muna sana kasi ba daw raw pala yata ata nanaman ulit uli just really so even always still also sometimes kinda"
  .split(" ")
/** Where a sentence ends. It may come in between as well: people type a period anywhere. */
export const END = "z"
/** Whatever may come in between the words of a phrase. */
export const SMALL = new Set([...SMALL_WORDS.map(single), END])

/** How people type on a phone, and the way the lists spell it. */
const SPELLED: Record<string, string> = {
  im: "i am", ive: "i have", u: "you", dont: "do not", dnt: "do not", didnt: "did not", doesnt: "does not", cant: "can not", cnt: "can not", cannot: "can not",
  wasnt: "was not", werent: "were not", wont: "will not", wouldnt: "would not", isnt: "is not", wanna: "want to", wan2: "want to", wnat: "want", wnt: "want", gonna: "going to", noone: "no one",
  havent: "have not", hasnt: "has not", whats: "what is", theres: "there is", hes: "he is", shes: "she is", theyre: "they are",
  aq: "ako", aqo: "ako", akong: "ako", q: "ko", qo: "ko", kong: "ko", kona: "ko na", kna: "ko na", gustoko: "gusto ko", gsto: "gusto", gustu: "gusto", gus2: "gusto", gustong: "gusto",
  di: "hindi", d: "hindi", hnd: "hindi", hndi: "hindi", hinde: "hindi", hindina: "hindi na", dina: "hindi na", dko: "hindi ko", diko: "hindi ko", dq: "hindi ko", dna: "hindi na",
  ayoko: "ayaw ko", ayokong: "ayaw ko", ayokona: "ayaw ko na", ayoq: "ayaw ko", ayw: "ayaw", ayawko: "ayaw ko", n: "na", nang: "na", nalang: "na lang", nlng: "na lang", nlang: "na lang", lng: "lang",
  sya: "siya", xa: "siya", siyang: "siya", syang: "siya", silang: "sila", nya: "niya", nyang: "niya", niyang: "niya", nilang: "nila", kya: "kaya", bhay: "buhay", buhayin: "buhay", sariling: "sarili", walang: "wala", wlang: "wala", mundong: "mundo",
  ndi: "hindi", hell: "he will", shell: "she will", theyll: "they will", kc: "kasi", kse: "kasi", nmn: "naman", nnmn: "naman", cla: "sila", cya: "siya", saken: "akin", skn: "akin", wg: "wag", khit: "kahit", natakot: "natatakot", ntatakot: "natatakot", nakakatakot: "nakakatakot",
  maraming: "marami", samin: "amin", kame: "kami", kaming: "kami", hindipa: "hindi", dipa: "hindi", ganang: "gana", pang: "pa", kuwenta: "kwenta", huwag: "wag", nyo: "niyo", sakin: "akin",
}

const spelled = new Map(Object.entries(SPELLED).map(([typed, usual]) => [single(typed), usual.split(" ").map(single).join(" ")]))

const INSTEAD_OF: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "@": "a", $: "s" }

/** Its words: lower case, no accents or marks, each spelled the usual way. */
export function plainly(words: string): string[] {
  const typed = words
    .toLowerCase()
    // Some have learned that a word with a number in it gets past a filter: 'k1ll', 'r4pe'.
    .replace(/([a-z])([01345@$])(?=[a-z])/g, (_, before: string, mark: string) => before + INSTEAD_OF[mark])
    .replace(/\bk!l/g, "kil")
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’‘`]/g, "")
    .replace(/[.!?\n]+/g, ` ${END} `)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(my|him|her|your) self\b/g, "$1self")
    // 'cnabi' is 'sinabi'.
    .replace(/\bcn(?=[a-z])/g, "sin")
  const usual = typed.trim().split(" ").map((word) => spelled.get(single(word)) ?? single(word))
  // 'Pagod na ko' is 'pagod na ako'.
  return `${usual.join(" ").replace(/\bna ko\b/g, "na ako")} ${END}`.split(" ")
}
