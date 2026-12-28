import type { Book } from "@/lib/bible/books"
import { numbersOf, type ChapterText, type Verse } from "@/lib/bible/chapter"
import { readChapter } from "@/lib/bible/text"
import { PUBLISHED, type LentVersion, type Published } from "@/lib/bible/versions"

/**
 * Bibles that belong to a publisher, from the publisher's own service. Server
 * only: it uses the church's keys.
 *
 *   YOUVERSION_APP_KEY   platform.youversion.com: NIV, NASB and AMP, each once its
 *                        publisher's license has been accepted there
 *   ESV_API_KEY          api.esv.org: the ESV
 *
 * Both are free for an app that's free itself. Neither lets anyone keep a copy,
 * so nothing is: a chapter stays in the server's memory for ten minutes at most,
 * for the thirty people who open it at the same moment. The ESV allows that for
 * 500 verses. YouVersion says with each answer how long it may be used again
 * (developers.youversion.com/guides/caching).
 */
export interface Lent {
  text: ChapterText
  /** Verses that our own first Bible leaves out too, because the oldest copies don't have them. */
  notInTheOldest: number[]
  /** Has to be under the words, in the publisher's own. */
  rights: string
  /** For how long it may be used again. */
  forMs: number
  site: { name: string; href: string }
}

const KEYS = { youversion: "YOUVERSION_APP_KEY", esv: "ESV_API_KEY" } as const
/** A key that was pasted may have come with a line break in it, or quote marks around it. */
const keyFor = (lent: keyof typeof KEYS) => process.env[KEYS[lent]]?.replace(/[\s"']+/g, "") || null
const publisherOf = (id: LentVersion) => PUBLISHED.find((version) => version.id === id)! as Published & { lent: keyof typeof KEYS }

const TOO_LONG_MS = 8_000
const FOR_MS = 10 * 60_000
/** The most that these services let anyone hold on to. */
const MOST_VERSES = 500
const lately = new Map<string, { until: number; lent: Lent }>()

class Refused extends Error {}

/** Each publisher has a license of its own, so a key may open the NIV and not the NASB. What it was the last time counts for an hour. */
const opens = new Map<LentVersion, { at: number; yes: boolean }>()
const AN_HOUR = 60 * 60_000
/** Nobody waits longer than this for a menu. */
const SHORT_MS = 2_500

async function doesOpen(id: LentVersion): Promise<boolean> {
  const { lent } = publisherOf(id)
  const key = keyFor(lent)
  if (!key) return false
  const known = opens.get(id)
  if (known && Date.now() - known.at < AN_HOUR) return known.yes
  try {
    // Without a license YouVersion tells about a Bible, but not about a book in it.
    await (lent === "esv" ? askCrossway(key, { q: "John 11:35" }, SHORT_MS) : askYouVersion(key, id, "/books/JHN", SHORT_MS))
    opens.set(id, { at: Date.now(), yes: true })
  } catch (error) {
    // Without an answer it may still be on its way back.
    if (!(error instanceof Refused)) return known?.yes ?? true
    opens.set(id, { at: Date.now(), yes: false })
  }
  return opens.get(id)!.yes
}

/** Those that can be read here, with the keys there are and the licenses the church has accepted. */
export async function lentHere(): Promise<LentVersion[]> {
  const all = PUBLISHED.flatMap(({ id, lent }) => (lent ? [id as LentVersion] : []))
  const open = await Promise.all(all.map(doesOpen))
  return all.filter((_, i) => open[i])
}

/** Questions that are on their way. Whoever asks the same meanwhile waits for that answer: a publisher only takes so many a minute. */
const asking = new Map<string, Promise<Lent | null>>()

/** Null when it can't be opened here: no key, a license that isn't accepted, or no answer. */
export async function borrow(id: LentVersion, book: Book, chapter: number): Promise<Lent | null> {
  const key = keyFor(publisherOf(id).lent)
  if (!key) return null
  const name = `${id} ${book.code} ${chapter}`
  const known = lately.get(name)
  if (known && Date.now() < known.until) return known.lent
  if (!asking.has(name)) asking.set(name, askFor(name, key, id, book, chapter).finally(() => asking.delete(name)))
  return asking.get(name)!
}

async function askFor(name: string, key: string, id: LentVersion, book: Book, chapter: number): Promise<Lent | null> {
  const publisher = publisherOf(id).lent
  try {
    const got = publisher === "esv" ? await fromCrossway(key, book, chapter) : await fromYouVersion(key, id, book, chapter)
    // All of it, or it's not a chapter that anyone should read.
    const [theirs, ours] = [got.text, (await readChapter(book, chapter))!].map(({ verses }) => verses.flatMap(numbersOf))
    if (theirs[0] !== 1 || theirs.at(-1)! < ours.at(-1)! - 2 || theirs.length < ours.length * 0.9) throw new Error("some of the verses are missing")
    const lent = { ...got, notInTheOldest: Array.from({ length: ours.at(-1)! }, (_, i) => i + 1).filter((n) => !ours.includes(n)) }
    // Nobody may keep half of a book, and three chapters are more than half of Jude.
    if (book.chapters > 2) remember(name, lent)
    return lent
  } catch (error) {
    if (error instanceof Refused) opens.set(id, { at: Date.now(), yes: false })
    // Whatever went wrong, the key isn't for the log.
    console.error(`${id} didn't open:`, (error instanceof Error ? error.message : String(error)).replaceAll(key, "(the key)"))
    return null
  }
}

function remember(name: string, lent: Lent) {
  lately.delete(name)
  lately.set(name, { until: Date.now() + lent.forMs, lent })
  let verses = 0
  for (const [one, { until, lent }] of [...lately].reverse()) {
    verses += lent.text.verses.length
    if (verses > MOST_VERSES || Date.now() >= until) lately.delete(one)
  }
}

/** What a publisher says about using an answer again. Nothing means no. */
export function mayUseAgainFor({ headers }: Pick<Response, "headers">): number {
  const said = headers.get("Cache-Control") ?? ""
  const seconds = Number(/(?:^|[\s,])max-age=(\d+)/i.exec(said)?.[1] ?? 0) - Number(headers.get("Age") ?? 0)
  return /\b(?:no-store|no-cache|private)\b/i.test(said) || !(seconds > 0) ? 0 : Math.min(seconds * 1000, FOR_MS)
}
/** Who has heard enough of us, and until when. */
const waitFor = new Map<string, number>()

/**
 * Next keeps no answer that nobody told it to keep. Don't say `cache: "no-store"`
 * as well: our own chapters are made once and kept, with a menu that says which
 * of these open, and Next breaks off a page like that when it's told so.
 */
async function ask<T>(url: string, headers: Record<string, string>, waitMs = TOO_LONG_MS): Promise<{ it: T; forMs: number }> {
  const { host } = new URL(url)
  if (Date.now() < (waitFor.get(host) ?? 0)) throw new Error(`${host} wants us to wait`)
  const answer = await fetch(url, { headers: { Accept: "application/json", ...headers }, redirect: "error", signal: AbortSignal.timeout(waitMs) })
  if (answer.status === 429) waitFor.set(host, Date.now() + (Number(answer.headers.get("Retry-After")) || 60) * 1000)
  if (!answer.ok) throw new ([401, 403, 404].includes(answer.status) ? Refused : Error)(`${host} said ${answer.status}`)
  return { it: (await answer.json()) as T, forMs: mayUseAgainFor(answer) }
}

/** What's in a page stays what it is: '&amp;' is '&'. */
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ldquo: "“", rdquo: "”", lsquo: "‘", rsquo: "’", mdash: "—", ndash: "–", hellip: "…" }
const decode = (text: string) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) =>
    name[0] !== "#" ? (ENTITIES[name.toLowerCase()] ?? whole) : String.fromCodePoint(name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1))),
  )

/** In the right order, and without the ones that have no words here: the oldest copies don't have those. */
function checked(number: number, { title, poem, verses }: Omit<ChapterText, "number">): ChapterText {
  const inOrder = verses.every(({ n }, i) => n > (i > 0 ? numbersOf(verses[i - 1]).at(-1)! : 0))
  const told = verses.filter(({ text }) => text)
  if (told.length < 2 || !inOrder || told[0].n !== 1) throw new Error("the words came in a way we can't read")
  return { number, title, poem, verses: told }
}

/** Not the Bible's own words: numbers to look at, notes, headings, and the letters above each part of Psalm 119. */
const ASIDE = /^(yv-vlbl|yv-n|yv-h|vlbl|note|label|f|x|va|vp|ca|cp|s\d?|ms\d?|mt\d?|mr|r|sr|sp|cl|cd|qa)$/
/** In print, the Name has small capitals. Without them it's LORD, the way our own Bibles have it. */
const CAPITALS = /^(nd|sc)$/

/** Their page for one chapter: a div for each paragraph or line, and an empty span in front of each verse that says its number. */
export function readTheirPage(html: string, number: number): ChapterText {
  const verses: Verse[] = []
  let title = ""
  let [lines, blocks] = [0, 0]
  let [starts, block] = [true, ""]
  const open: { aside: boolean; capitals: boolean; label: boolean }[] = []
  const say = (words: string) => {
    if (block === "d" && verses.length === 0) title += words
    else if (verses.length > 0) verses.at(-1)!.text += words
  }
  for (const [piece] of html.matchAll(/<[^>]+>|[^<]+/g)) {
    if (!piece.startsWith("<")) {
      const words = decode(piece)
      const [, to] = (open.some(({ label }) => label) && /^\s*\d+\s*[-–]\s*(\d+)\s*$/.exec(words)) || []
      // 'Verse 3-4' has one number in front of it, and both to look at.
      if (to && verses.length > 0) verses.at(-1)!.to = Number(to)
      if (open.some(({ aside }) => aside)) continue
      say(open.some(({ capitals }) => capitals) ? words.toUpperCase() : words)
      // A paragraph that begins in the middle of a verse isn't the next one's.
      if (words.trim() && verses.length > 0) starts = false
      continue
    }
    if (piece.startsWith("</")) {
      open.pop()
      continue
    }
    if (/^<br\b/i.test(piece)) {
      say(" ")
      continue
    }
    if (piece.endsWith("/>")) continue
    const names = (/\bclass=["']([^"']*)["']/.exec(piece)?.[1] ?? "").split(/\s+/)
    const isTitle = names.includes("d")
    // Cells of one row stand beside each other.
    if (/^<(td|th)\b/i.test(piece)) say(" ")
    if (/^<(div|p|table|tr)\b/i.test(piece)) {
      block = isTitle ? "d" : names[0]
      blocks++
      if (/^q/.test(block)) lines++
      // A line of a poem goes on with the verse it's in.
      else starts = true
      say(" ")
    }
    open.push({ aside: !isTitle && names.some((name) => ASIDE.test(name)), capitals: names.some((name) => CAPITALS.test(name)), label: names.includes("yv-vlbl") })
    const [, verse, to] = (names.includes("yv-v") && /\bv=["'](\d+)(?:-(\d+))?/.exec(piece)) || []
    if (verse && Number(verse) !== verses.at(-1)?.n) {
      verses.push({ n: Number(verse), ...(to && { to: Number(to) }), text: "", starts })
      starts = false
    }
  }
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim()
  return checked(number, { title: tidy(title) || null, poem: lines > blocks / 2, verses: verses.map((verse) => ({ ...verse, text: tidy(verse.text) })) })
}

const askYouVersion = <T>(key: string, id: LentVersion, what: string, waitMs?: number) =>
  ask<T>(`https://api.youversion.com/v1/bibles/${publisherOf(id).youVersion[0]}${what}`, { "X-YVP-App-Key": key }, waitMs)

async function fromYouVersion(key: string, id: LentVersion, book: Book, chapter: number): Promise<Omit<Lent, "notInTheOldest">> {
  const [about, passage] = await Promise.all([
    askYouVersion<{ title: string; copyright?: string | null; promotional_content?: string | null }>(key, id, ""),
    askYouVersion<{ content: string }>(key, id, `/passages/${book.code}.${chapter}?format=html&include_headings=false&include_notes=false`),
  ])
  const rights = decode((about.it.copyright || about.it.promotional_content || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
  if (!rights) throw new Error("it came without a word about whose it is")
  return { text: readTheirPage(passage.it.content, chapter), rights, forMs: Math.min(about.forMs, passage.forMs), site: { name: "YouVersion", href: "https://www.youversion.com" } }
}

/** '[1] In the beginning was the Word, … [2] He was …', with an empty line between paragraphs. */
export function readTheirWords(words: string, number: number, poem: boolean): ChapterText {
  const [, ...found] = words.split(/\[(\d+)\]/)
  const before = words.slice(0, words.indexOf("["))
  const verses: Verse[] = []
  let starts = true
  for (let i = 0; i < found.length; i += 2) {
    const text = found[i + 1]
    verses.push({ n: Number(found[i]), text: text.replace(/\s+/g, " ").trim(), starts })
    starts = /\n\s*\n\s*$/.test(text)
  }
  return checked(number, { title: before.replace(/\s+/g, " ").trim() || null, poem, verses })
}

const askCrossway = <T>(key: string, query: Record<string, string>, waitMs?: number) =>
  ask<T>(`https://api.esv.org/v3/passage/text/?${new URLSearchParams(query)}`, { Authorization: `Token ${key}` }, waitMs)

const POEMS = new Set(["PSA", "PRO", "SNG", "LAM", "JOB"])
async function fromCrossway(key: string, book: Book, chapter: number): Promise<Omit<Lent, "notInTheOldest">> {
  const { it } = await askCrossway<{ passages: string[] }>(key, {
    // With a number behind it, Jude has verses.
    q: book.chapters === 1 ? book.name : `${book.name} ${chapter}`,
    "include-passage-references": "false",
    "include-headings": "false",
    "include-footnotes": "false",
    "include-short-copyright": "false",
    "include-copyright": "false",
    "include-first-verse-numbers": "true",
    "indent-paragraphs": "0",
    "indent-poetry": "false",
    "indent-declares": "0",
    "indent-psalm-doxology": "0",
    "line-length": "0",
  })
  return {
    text: readTheirWords(it.passages[0] ?? "", chapter, POEMS.has(book.code)),
    // Word for word from api.esv.org.
    rights:
      "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved. " +
      "The ESV text may not be quoted in any publication made available to the public by a Creative Commons license. The ESV may not be translated into any other language. " +
      "Users may not copy or download more than 500 verses of the ESV Bible or more than one half of any book of the ESV Bible.",
    forMs: FOR_MS,
    site: { name: "esv.org", href: "https://www.esv.org" },
  }
}
