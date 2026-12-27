import { slips } from "@/lib/slips"

/** The 66 books. `code` is the USFM one, which is also what Bible apps use in their links. */
export interface Book {
  code: string
  name: string
  /** In an address: /bible/1-corinthians/13 */
  slug: string
  chapters: number
  part: "old" | "new"
}

/**
 * code | name | chapters | other ways people type it. The Filipino names are
 * here because that's what is printed on the Bible many of them own.
 */
const LIST = `
GEN|Genesis|50|gen ge gn
EXO|Exodus|40|exod exo ex exodo
LEV|Leviticus|27|lev lv levitico
NUM|Numbers|36|num nm nu bilang, mga bilang
DEU|Deuteronomy|34|deut deu dt deuteronomio
JOS|Joshua|24|josh jos josue
JDG|Judges|21|judg jdg jg hukom, mga hukom
RUT|Ruth|4|rut ru
1SA|1 Samuel|31|1 sam, 1 sa, 1 sm
2SA|2 Samuel|24|2 sam, 2 sa, 2 sm
1KI|1 Kings|22|1 kgs, 1 ki, 1 hari, 1 mga hari
2KI|2 Kings|25|2 kgs, 2 ki, 2 hari, 2 mga hari
1CH|1 Chronicles|29|1 chron, 1 chr, 1 ch, 1 cronica, 1 mga cronica
2CH|2 Chronicles|36|2 chron, 2 chr, 2 ch, 2 cronica, 2 mga cronica
EZR|Ezra|10|ezr ezras
NEH|Nehemiah|13|neh nehemias
EST|Esther|10|esth est ester
JOB|Job|42|jb
PSA|Psalms|150|psalm pss psa ps awit, mga awit, salmo
PRO|Proverbs|31|prov pro prv pr kawikaan, mga kawikaan
ECC|Ecclesiastes|12|eccl ecc eccles mangangaral, ang mangangaral
SNG|Song of Solomon|8|song sng sos ss, song of songs, awit ng mga awit, awit ni solomon
ISA|Isaiah|66|isa is isaias
JER|Jeremiah|52|jer jr jeremias
LAM|Lamentations|5|lam panaghoy, mga panaghoy
EZK|Ezekiel|48|ezek ezk eze ezequiel
DAN|Daniel|12|dan dn
HOS|Hosea|14|hos oseas
JOL|Joel|3|jol jl
AMO|Amos|9|am
OBA|Obadiah|1|obad oba ob obadias
JON|Jonah|4|jon jonas
MIC|Micah|7|mic mi mikas
NAM|Nahum|3|nah nam na
HAB|Habakkuk|3|hab habakuk
ZEP|Zephaniah|3|zeph zep zefanias
HAG|Haggai|2|hag hg hagai
ZEC|Zechariah|14|zech zec zacarias
MAL|Malachi|4|mal malakias
MAT|Matthew|28|matt mat mt mateo
MRK|Mark|16|mar mrk mk marcos
LUK|Luke|24|luk lk lucas
JHN|John|21|jhn joh jn juan
ACT|Acts|28|act ac gawa, mga gawa, acts of the apostles
ROM|Romans|16|rom ro rm roma, mga taga roma, taga roma
1CO|1 Corinthians|16|1 cor, 1 co, 1 corinto
2CO|2 Corinthians|13|2 cor, 2 co, 2 corinto
GAL|Galatians|6|gal ga galacia
EPH|Ephesians|6|eph ef efeso
PHP|Philippians|4|phil php pp filipos
COL|Colossians|4|col colosas
1TH|1 Thessalonians|5|1 thess, 1 thes, 1 th, 1 tesalonica
2TH|2 Thessalonians|3|2 thess, 2 thes, 2 th, 2 tesalonica
1TI|1 Timothy|6|1 tim, 1 ti, 1 timoteo
2TI|2 Timothy|4|2 tim, 2 ti, 2 timoteo
TIT|Titus|3|tit tito
PHM|Philemon|1|philem phlm phm filemon
HEB|Hebrews|13|heb hebreo, mga hebreo
JAS|James|5|jas jam jm santiago
1PE|1 Peter|5|1 pet, 1 pe, 1 pt, 1 pedro
2PE|2 Peter|3|2 pet, 2 pe, 2 pt, 2 pedro
1JN|1 John|5|1 jn, 1 jhn, 1 joh, 1 juan
2JN|2 John|1|2 jn, 2 jhn, 2 joh, 2 juan
3JN|3 John|1|3 jn, 3 jhn, 3 joh, 3 juan
JUD|Jude|1|jud jde judas
REV|Revelation|22|rev rv pahayag apocalipsis, revelations
`

/** The New Testament starts here. */
const MATTHEW = 39

const rows = LIST.trim()
  .split("\n")
  .map((line) => line.split("|"))

export const BOOKS: Book[] = rows.map(([code, name, chapters], i) => ({
  code,
  name,
  slug: name.toLowerCase().replace(/ /g, "-"),
  chapters: Number(chapters),
  part: i < MATTHEW ? "old" : "new",
}))

const byCode = new Map(BOOKS.map((book) => [book.code, book]))
const bySlug = new Map(BOOKS.map((book) => [book.slug, book]))
const byName = new Map<string, Book>()
rows.forEach(([, name, , others], i) => {
  // "1 cor, 1 co" is a list with commas; "gen ge gn" is one with spaces.
  const words = others.split(", ").flatMap((entry) => (/^[123] |^(mga|taga|ang|song|awit|acts) /.test(entry) ? [entry] : entry.split(" ")))
  for (const typed of [name.toLowerCase(), ...words]) byName.set(typed.replace(/ /g, ""), BOOKS[i])
})

export const bookByCode = (code: string): Book => byCode.get(code)!
export const bookBySlug = (slug: string): Book | null => bySlug.get(slug) ?? null

const nameOf = (typed: string) =>
  typed
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f.]/g, "")
    .trim()
    .replace(/^(?:first|1st|i|unang?)\s+(?=[a-z])/, "1 ")
    .replace(/^(?:second|2nd|ii|ikalawang?|pangalawang)\s+(?=[a-z])/, "2 ")
    .replace(/^(?:third|3rd|iii|ikatlong?|pangatlong)\s+(?=[a-z])/, "3 ")
    // 'The gospel of John', 'aklat ng mga Awit', 'first letter to the Corinthians'.
    .replace(/^([123]\s+)?(?:(?:the|ang)\s+)?(?:gospel|book|letter|epistle|ebanghelyo|aklat|sulat)\s+(?:of|to|according to|ni|ng|sa|ayon kay)\s+(?:(?:the|san|st|saint)\s+)?/, "$1")
    // '1 Mga Taga-Corinto' is how it's printed.
    .replace(/^([123]\s*)?(?:mga\s+)?taga[\s-]+(?=[a-z])/, "$1")
    .replace(/\s+/g, "")

/** Whatever way it's typed: 1 Cor, I Corinthians, First Corinthians, 1 Corinto. */
export const findBook = (typed: string): Book | null => byName.get(nameOf(typed)) ?? null

/** Everyday words that look like a book's Tagalog name, or an English one: 'tawa' is laughter, and Gawa is Acts. */
const NO_BOOKS = new Set("tawa tita bilanggo romance".split(" "))

/** Phillipians, Isaih and Jonh are books too. One slip, or two in a longer name. Null when it could just as well be another book. */
export function nearestBook(typed: string): Book | null {
  const name = nameOf(typed)
  const exactly = byName.get(name)
  if (exactly || name.length < 4 || NO_BOOKS.has(name)) return exactly ?? null
  let nearest: Book | null = null
  let least = name.length > 6 ? 2.1 : 1.1
  for (const [other, book] of byName) {
    // The shortest ones are close to everything. And 1 John is never 2 John.
    if (other.length < 4 || /^\d?/.exec(other)![0] !== /^\d?/.exec(name)![0]) continue
    // 'Judge' is on its way to Judges, not to Jude.
    const far = other.startsWith(name) ? 0.8 : slips(name, other)
    if (far < least) [nearest, least] = [book, far]
    else if (far === least && nearest !== book) nearest = null
  }
  return nearest
}

/** 'corinthians' and '1 cor' without their numbers: both letters to the Corinthians. */
const byNumber = new Map<string, Set<Book>>()
for (const [typed, book] of byName) {
  const name = /^[123](\D{2,})$/.exec(typed)?.[1]
  if (name) byNumber.set(name, (byNumber.get(name) ?? new Set()).add(book))
}

/** 'Corinthians' or 'Peter' by itself. Only as it's spelled: 'king' may just be a word. */
export const sameNamed = (typed: string): Book[] => (nameOf(typed).length > 2 ? [...(byNumber.get(nameOf(typed)) ?? [])] : [])

/** Somebody new to the Bible doesn't know that there are two of it, or three. Empty when that's not what they typed. */
export function numberedBooks(typed: string): Book[] {
  const name = nameOf(typed)
  const exactly = byNumber.get(name)
  if (exactly || name.length < 5) return [...(exactly ?? [])]
  const [nearest] = [...byNumber]
    .filter(([other]) => other.length > 4)
    .map(([other, books]) => ({ books, far: other.startsWith(name) ? 0.8 : slips(name, other) }))
    .sort((a, b) => a.far - b.far)
  return nearest.far <= (name.length > 6 ? 2 : 1) ? [...nearest.books] : []
}
