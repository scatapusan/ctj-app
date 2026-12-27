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
  havent: "have not", hasnt: "has not", whats: "what is", theres: "there is", thats: "that is", hes: "he is", shes: "she is", theyre: "they are",
  aq: "ako", aqo: "ako", akong: "ako", q: "ko", qo: "ko", kong: "ko", kona: "ko na", kna: "ko na", gustoko: "gusto ko", gsto: "gusto", gustu: "gusto", gus2: "gusto", gustong: "gusto",
  di: "hindi", d: "hindi", hnd: "hindi", hndi: "hindi", hinde: "hindi", hindina: "hindi na", dina: "hindi na", dko: "hindi ko", diko: "hindi ko", dq: "hindi ko", dna: "hindi na",
  ayoko: "ayaw ko", ayokong: "ayaw ko", ayokona: "ayaw ko na", ayko: "ayaw ko", aykona: "ayaw ko na", mbuhay: "mabuhay", mabhay: "mabuhay", ayoq: "ayaw ko", ayw: "ayaw", ayawko: "ayaw ko", n: "na", nang: "na", nalang: "na lang", nlng: "na lang", nlang: "na lang", lng: "lang",
  sya: "siya", xa: "siya", siyang: "siya", syang: "siya", silang: "sila", nya: "niya", nyang: "niya", niyang: "niya", nilang: "nila", kya: "kaya", bhay: "buhay", buhayin: "buhay", sariling: "sarili", walang: "wala", wlang: "wala", mundong: "mundo",
  ndi: "hindi", hell: "he will", shell: "she will", theyll: "they will", kc: "kasi", kse: "kasi", nmn: "naman", nnmn: "naman", cla: "sila", cya: "siya", saken: "akin", skn: "akin", wg: "wag", khit: "kahit", natakot: "natatakot", ntatakot: "natatakot", nakakatakot: "nakakatakot",
  maraming: "marami", madami: "marami", madaming: "marami", daming: "marami", gustokona: "gusto ko na", gustokonang: "gusto ko na", nako: "na ako", nakong: "na ako", nko: "na ako", nq: "na ako", naq: "na ako", pako: "pa ako", pakong: "pa ako",
  dinako: "hindi na ako", dnako: "hindi na ako", dipako: "hindi pa ako", dkona: "hindi ko na", dikona: "hindi ko na", konalang: "ko na lang", konang: "ko na", kunang: "ko na", kuna: "ko na",
  nkakapagod: "nakakapagod", nakakapagud: "nakakapagod", bkt: "bakit", bkit: "bakit", sna: "sana", wla: "wala", tpos: "tapos", samin: "amin", kame: "kami", kaming: "kami", hindipa: "hindi", dipa: "hindi", dpa: "hindi", magcng: "magising", mgcng: "magising", ganang: "gana", laging: "lagi", huling: "huli", pang: "pa", kuwenta: "kwenta", huwag: "wag", nyo: "niyo", sakin: "akin",
}

const spelled = new Map(Object.entries(SPELLED).map(([typed, usual]) => [single(typed), usual.split(" ").map(single).join(" ")]))

/** What some hide a letter or two of: 'su!cide', 'r**ed', 'h*ts me'. */
const HIDDEN = "suicide suicidal kill killed killing die harm rape raped molest molested abuse abused hit hits touch touched sex nudes gahasa ginahasa pakamatay magpakamatay mamatay patayin laslas bugbog".split(" ")
function shown(word: string): string {
  const pattern = new RegExp(`^${word.replace(/^@/, "a").replace(/[*!]+/g, (signs) => `[a-z]{1,${signs.length + 1}}`)}$`)
  return HIDDEN.find((one) => pattern.test(one)) ?? word
}

const INSTEAD_OF: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "@": "a", $: "s" }

/** Its words: lower case, no accents or marks, each spelled the usual way. */
export function plainly(words: string): string[] {
  const typed = words
    .toLowerCase()
    // Some have learned that a word with a number in it gets past a filter: 'k1ll', 'r4pe'.
    .replace(/([a-z])([01345@$])(?=[a-z])/g, (_, before: string, mark: string) => before + INSTEAD_OF[mark])
    .replace(/(?:@|[a-z]+[*!])[a-z*!]*[a-z]/g, shown)
    .normalize("NFD")
    .replace(/[\u0300-\u036f'’‘`]/g, "")
    .replace(/[.!?\n]+/g, ` ${END} `)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(my|him|her|your) self\b/g, "$1self")
    // 'cnabi' is 'sinabi'.
    .replace(/\bcn(?=[a-z])/g, "sin")
  const usual = typed.trim().split(" ").map((word) => spelled.get(single(word)) ?? single(word))
  // 'Pagod na ko' is 'pagod na ako'.
  return `${usual.join(" ").replace(/\b([np]a) ko\b/g, "$1 ako")} ${END}`.split(" ")
}
