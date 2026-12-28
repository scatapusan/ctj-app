import type { Ref } from "@/lib/bible/refs"

/**
 * The Bibles that somebody can read here.
 *
 * Ours are free for everyone, so their words are in the app: they open at once,
 * and without signal for whoever keeps them. The others belong to a publisher.
 * Where the publisher lends the words to a church's app, they come from there,
 * once the church has asked for a key (lib/bible/publishers.ts). They're never
 * kept, and until there's a key a link opens the same chapter on YouVersion.
 */
interface About {
  short: string
  name: string
  language: "English" | "Tagalog"
  /** For whoever doesn't know which one to choose. */
  about: string
}

export const OURS = [
  { id: "bsb", short: "BSB", name: "Berean Standard Bible", language: "English", about: "The English of today, close to the original." },
  { id: "kjv", short: "KJV", name: "King James Version", language: "English", about: "The old words that many know by heart." },
  { id: "asnd", short: "ASND", name: "Ang Salita ng Diyos", language: "Tagalog", about: "The Tagalog of today, easy to follow." },
] as const satisfies readonly ({ id: string } & About)[]
export type OurVersion = (typeof OURS)[number]["id"]

/** `youVersion` is their number for it, with the name that goes behind it in a link. `lent` is who lends its words to an app like ours. */
export const PUBLISHED = [
  { id: "niv", short: "NIV", name: "New International Version", language: "English", about: "The one most churches read from.", youVersion: [111, "NIV"], lent: "youversion" },
  { id: "nlt", short: "NLT", name: "New Living Translation", language: "English", about: "Easy, everyday English.", youVersion: [116, "NLT"], lent: null },
  { id: "esv", short: "ESV", name: "English Standard Version", language: "English", about: "Word for word, good for study.", youVersion: [59, "ESV"], lent: "esv" },
  { id: "nkjv", short: "NKJV", name: "New King James Version", language: "English", about: "The King James in newer English.", youVersion: [114, "NKJV"], lent: null },
  { id: "nasb", short: "NASB", name: "New American Standard Bible", language: "English", about: "As close to the original as it gets.", youVersion: [2692, "NASB2020"], lent: "youversion" },
  { id: "amp", short: "AMP", name: "Amplified Bible", language: "English", about: "Says more about what a word means.", youVersion: [1588, "AMP"], lent: "youversion" },
  { id: "mbb", short: "MBB", name: "Magandang Balita Biblia", language: "Tagalog", about: "The Tagalog that most people know.", youVersion: [144, "MBB05"], lent: null },
] as const satisfies readonly ({ id: string; youVersion: readonly [number: number, name: string]; lent: "youversion" | "esv" | null } & About)[]
export type Published = (typeof PUBLISHED)[number]
export type PublishedVersion = Published["id"]
/** Those that can be read here once there's a key. */
export type LentVersion = Extract<Published, { lent: string }>["id"]

export type VersionId = OurVersion | PublishedVersion
export const VERSIONS = [...OURS, ...PUBLISHED]
export const versionById = (id: VersionId) => VERSIONS.find((version) => version.id === id)!

/** Everything outside the reader is in this one: lessons, plans, the verse of the day. */
export const FIRST: OurVersion = "bsb"
export const isOurs = (id: string): id is OurVersion => OURS.some((version) => version.id === id)

/** Where Tagalog words are looked for. */
export const TAGALOG: OurVersion = "asnd"
/** For whoever has the phone read to them, so that Tagalog doesn't sound like English. The page itself is in English. */
export const langOf = (id: VersionId): string | undefined => (versionById(id).language === "Tagalog" ? "fil" : undefined)

/** For a line of links under a passage, where all of them would be too many. */
export const BEST_KNOWN = ["kjv", "niv", "nlt", "esv", "asnd"] as const satisfies readonly VersionId[]

/** The same chapter in another one: '/bible/john/3?v=16' is '/bible/john/3/kjv?v=16' in the King James. */
export function inVersion(href: string, id: VersionId): string {
  if (id === FIRST) return href
  const [page, marks] = href.split("?")
  return `${page}/${id}${marks ? `?${marks}` : ""}`
}

/** The same place on YouVersion, in a version that we may link to and not copy. */
export function onYouVersion({ book, chapter, verse, toChapter, toVerse }: Ref, id: PublishedVersion): string {
  const [number, name] = PUBLISHED.find((version) => version.id === id)!.youVersion
  const verses = verse === null || toChapter > chapter ? "" : `.${verse}${toVerse !== verse ? `-${toVerse}` : ""}`
  return `https://www.bible.com/bible/${number}/${book}.${chapter}${verses}.${name}`
}

/** For when there's no signal, and the phone has this chapter only in another one. */
export const whyInstead = (wanted: VersionId, shown: VersionId) =>
  `The ${versionById(wanted).short} ${isOurs(wanted) ? "isn't on this phone" : "needs signal"}, so this is the ${versionById(shown).short}.`
