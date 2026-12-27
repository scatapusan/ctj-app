import type { Book } from "@/lib/bible/books"
import { FIRST, type VersionId } from "@/lib/bible/versions"

/**
 * An address stays in the phone's history, and whoever holds the phone next can
 * read it there. So words that sound like they're about somebody themselves
 * never get into one: "ayoko na", or what a stepfather does. The address only
 * has a number then, and the words go along in a cookie, for long enough to get
 * there on weak signal and to load the page once more.
 */
export const TYPED_COOKIE = "ctj_typed"
const FOR_S = 5 * 60

/** Nobody remembers a longer verse than this. */
export const LONGEST = 200

interface Search {
  q: string
  part?: Book["part"]
  /** The one they read in, for when they type a place: John 3:16. */
  bible?: VersionId
  /** That number. */
  own?: string
}

export const searchHref = ({ q, part, bible = FIRST, own }: Search) =>
  `/bible?${new URLSearchParams({ q: own ? "" : q, ...(own && { own }), ...(part && { in: part }), ...(bible !== FIRST && { bible }) })}`

export const newNumber = () => Date.now().toString(36)

export const typedCookie = (own: string, words: string, isSecure: boolean) =>
  `${TYPED_COOKIE}=${own}.${encodeURIComponent(words)}; path=/bible; max-age=${FOR_S}; samesite=strict${isSecure ? "; secure" : ""}`

/** The words that go with that number. None anymore when that was longer ago, or when they've looked for something else since. */
export function wordsFor(own: string, cookie: string | undefined): string {
  const [, number, words] = /^([a-z0-9]+)\.([^]*)$/.exec(cookie ?? "") ?? []
  return number === own ? words : ""
}
