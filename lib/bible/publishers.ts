import type { Book } from "@/lib/bible/books"
import type { ChapterText, Verse } from "@/lib/bible/chapter"
import { PUBLISHED, type LentVersion } from "@/lib/bible/versions"

/**
 * Bibles that belong to a publisher, from the publisher's own service. Server
 * only: it uses the church's keys.
 *
 *   YOUVERSION_APP_KEY   platform.youversion.com: NIV, NASB and AMP, each once its
 *                        publisher's licence has been accepted there
 *   ESV_API_KEY          api.esv.org: the ESV
 *
 * Both are free for an app that's free itself. Neither lets anyone keep a copy,
 * so nothing is: a chapter stays in the server's memory for ten minutes at most,
 * for the thirty people who open it at the same moment.
 */
export interface Lent {
  text: ChapterText
  /** Has to be under the words, in the publisher's own. */
  rights: string
  site: { name: string; href: string }
}

const KEYS = { youversion: "YOUVERSION_APP_KEY", esv: "ESV_API_KEY" } as const

/** Those that can be read here, with the keys there are. */
export const lentHere = (): LentVersion[] => PUBLISHED.flatMap(({ id, lent }) => (lent && process.env[KEYS[lent]]?.trim() ? id : [])) as LentVersion[]

const TOO_LONG_MS = 8_000
const FOR_MS = 10 * 60_000
/** The most that these services let anyone hold on to. */
const MOST_VERSES = 500
const lately = new Map<string, { at: number; lent: Lent }>()

/** Null when it can't be opened here: no key, a licence that isn't accepted, or no answer. */
export async function borrow(id: LentVersion, book: Book, chapter: number): Promise<Lent | null> {
  const { lent, youVersion } = PUBLISHED.find((version) => version.id === id)!
  const key = lent && process.env[KEYS[lent]]?.trim()
  if (!key) return null
  const name = `${id} ${book.code} ${chapter}`
  const known = lately.get(name)
  if (known && Date.now() - known.at < FOR_MS) return known.lent
  try {
    const got = lent === "esv" ? await fromCrossway(key, book, chapter) : await fromYouVersion(key, youVersion[0], book, chapter)
    remember(name, got)
    return got
  } catch (error) {
    console.error(`${id} didn't open:`, error instanceof Error ? error.message : error)
    return null
  }
}

function remember(name: string, lent: Lent) {
  lately.delete(name)
  lately.set(name, { at: Date.now(), lent })
  let verses = 0
  for (const [one, { at, lent }] of [...lately].reverse()) {
    verses += lent.text.verses.length
    if (verses > MOST_VERSES || Date.now() - at > FOR_MS) lately.delete(one)
  }
}

async function ask<T>(url: string, headers: Record<string, string>): Promise<T> {
  const answer = await fetch(url, { headers: { Accept: "application/json", ...headers }, cache: "no-store", signal: AbortSignal.timeout(TOO_LONG_MS) })
  if (!answer.ok) throw new Error(`${new URL(url).host} said ${answer.status}`)
  return answer.json() as Promise<T>
}

/** What's in a page stays what it is: '&amp;' is '&'. */
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }
const decode = (text: string) =>
  text.replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) =>
    name[0] !== "#" ? (ENTITIES[name.toLowerCase()] ?? whole) : String.fromCodePoint(name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1))),
  )

/** All of it, in the right order, or it's not a chapter that anyone should read. */
function checked(number: number, { title, poem, verses }: Omit<ChapterText, "number">): ChapterText {
  const inOrder = verses.every(({ n, text }, i) => text && n > (verses[i - 1]?.n ?? 0))
  if (verses.length < 2 || !inOrder || verses[0].n !== 1) throw new Error("the words came in a way we can't read")
  return { number, title, poem, verses }
}

/** Their page for one chapter: a div for each paragraph or line, and an empty span in front of each verse that says its number. */
export function readTheirPage(html: string, number: number): ChapterText {
  const verses: Verse[] = []
  let title = ""
  let [lines, blocks] = [0, 0]
  let [starts, block] = [true, ""]
  /** Inside something that isn't the Bible's words: a number to look at, a note, a heading. */
  let aside = 0
  const open: { aside: boolean }[] = []
  for (const [piece] of html.matchAll(/<[^>]+>|[^<]+/g)) {
    if (!piece.startsWith("<")) {
      const words = decode(piece)
      if (aside) continue
      if (block === "d") title += words
      else if (verses.length > 0) {
        verses.at(-1)!.text += words
        // A paragraph that begins in the middle of a verse isn't the next one's.
        if (words.trim()) starts = false
      }
      continue
    }
    if (piece.startsWith("</")) {
      if (open.pop()?.aside) aside--
      continue
    }
    if (/^<br\b/i.test(piece)) {
      if (verses.length > 0) verses.at(-1)!.text += " "
      continue
    }
    if (piece.endsWith("/>")) continue
    const names = (/\bclass="([^"]*)"/.exec(piece)?.[1] ?? "").split(/\s+/)
    if (/^<(div|p|table|tr)\b/i.test(piece)) {
      block = names[0]
      blocks++
      if (/^q/.test(block)) lines++
      // A line of a poem goes on with the verse it's in.
      else starts = true
      if (verses.length > 0) verses.at(-1)!.text += " "
    }
    const isAside = names.some((name) => /^(yv-vlbl|yv-n|vlbl|note|f|x|s\d?|ms\d?|mr|r|sr|sp|cl|label)$/.test(name))
    if (isAside) aside++
    open.push({ aside: isAside })
    const verse = names.includes("yv-v") && Number(/\bv="(\d+)/.exec(piece)?.[1])
    if (verse && verse !== verses.at(-1)?.n) {
      verses.push({ n: verse, text: "", starts })
      starts = false
    }
  }
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim()
  return checked(number, { title: tidy(title) || null, poem: lines > blocks / 2, verses: verses.map((verse) => ({ ...verse, text: tidy(verse.text) })) })
}

async function fromYouVersion(key: string, version: number, book: Book, chapter: number): Promise<Lent> {
  const from = `https://api.youversion.com/v1/bibles/${version}`
  const headers = { "X-YVP-App-Key": key }
  const [about, passage] = await Promise.all([
    ask<{ title: string; copyright?: string | null; promotional_content?: string | null }>(from, headers),
    ask<{ content: string }>(`${from}/passages/${book.code}.${chapter}?format=html&include_headings=false&include_notes=false`, headers),
  ])
  const rights = decode((about.copyright || about.promotional_content || "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()
  if (!rights) throw new Error("it came without a word about whose it is")
  return { text: readTheirPage(passage.content, chapter), rights, site: { name: "YouVersion", href: "https://www.youversion.com" } }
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

const POEMS = new Set(["PSA", "PRO", "SNG", "LAM", "JOB"])
async function fromCrossway(key: string, book: Book, chapter: number): Promise<Lent> {
  const query = new URLSearchParams({
    q: `${book.name} ${chapter}`,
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
  const { passages } = await ask<{ passages: string[] }>(`https://api.esv.org/v3/passage/text/?${query}`, { Authorization: `Token ${key}` })
  return {
    text: readTheirWords(passages[0] ?? "", chapter, POEMS.has(book.code)),
    rights:
      "Scripture quotations are from the ESV® Bible (The Holy Bible, English Standard Version®), © 2001 by Crossway, a publishing ministry of Good News Publishers. Used by permission. All rights reserved.",
    site: { name: "esv.org", href: "https://www.esv.org" },
  }
}
