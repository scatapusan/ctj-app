"use client"

import { useEffect, useSyncExternalStore } from "react"
import { keepOnPhone } from "@/components/public/offline/worker"
import { BOOKS, type Book } from "@/lib/bible/books"
import { bookFile, chapterOf, type BookFile, type ChapterText } from "@/lib/bible/chapter"
import { FIRST, OURS, type OurVersion } from "@/lib/bible/versions"

/**
 * The whole Bible on this phone, for whoever asked for it: a file for each book,
 * where public/sw.js looks for them when there's no signal. Each of our Bibles
 * is asked for by itself. Most people read one.
 */
const CACHE = "ctj-bible"
const TRY_AGAIN_MS = 15_000
/** For one book, 50 KB at most. On Wi-Fi with no internet behind it, a browser would wait for minutes. */
const TOO_LONG_MS = 25_000

export interface WholeBible {
  /** How many books are here. Null until we've looked. */
  books: number | null
  /** The others are on their way. */
  coming: boolean
  /** Why the rest isn't coming at the moment. */
  stopped: "no signal" | "no room" | null
}

const NOT_LOOKED: WholeBible = { books: null, coming: false, stopped: null }
const pathOf = ({ url }: Request) => new URL(url).pathname

/** One of our Bibles, and how much of it is here. */
class Keeper {
  private state = NOT_LOOKED
  private listeners = new Set<() => void>()
  /** The download that's at work. */
  private work: AbortController | null = null
  private version: OurVersion

  constructor(version: OurVersion) {
    this.version = version
  }

  readonly now = () => this.state
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private change(next: Partial<WholeBible>) {
    this.state = { ...this.state, ...next }
    this.listeners.forEach((listener) => listener())
  }

  private file = (book: Book) => bookFile(book, this.version)
  /** Also what's left of an older one, with a lower number behind its name. */
  private isMine = (path: string) => path.startsWith(`/bible/data/${this.version}-`)

  /** One book, put where the others are. It gives up when the whole download does, and when nothing comes. */
  private async getBook(book: Book, cache: Cache, all: AbortSignal) {
    const one = new AbortController()
    const stop = () => one.abort()
    all.addEventListener("abort", stop)
    const timer = setTimeout(stop, TOO_LONG_MS)
    try {
      // We keep it, so the browser needn't do that a second time.
      const answer = await fetch(this.file(book), { cache: "no-store", signal: one.signal })
      if (!answer.ok) throw new Error(`${book.name} didn't load`)
      await cache.put(this.file(book), answer)
    } finally {
      clearTimeout(timer)
      all.removeEventListener("abort", stop)
    }
  }

  /** Two tabs would each fetch all of it. The second one waits, and then finds that there's nothing left to do. */
  private oneTabAtATime = (job: () => Promise<void>, signal: AbortSignal) =>
    "locks" in navigator ? navigator.locks.request(`${CACHE} ${this.version}`, { signal }, job) : job()

  /** Book by book, from wherever it stopped. The New Testament first, for whoever loses the signal halfway. */
  async get() {
    if (this.work) return
    const mine = (this.work = new AbortController())
    this.change({ coming: true, stopped: null })
    try {
      await this.oneTabAtATime(() => this.getAll(mine), mine.signal)
    } catch (error) {
      if (!mine.signal.aborted) this.change({ stopped: error instanceof DOMException && error.name === "QuotaExceededError" ? "no room" : "no signal" })
      mine.abort()
    }
    if (this.work !== mine) return
    this.work = null
    this.change({ coming: false })
  }

  private async getAll(mine: AbortController) {
    const cache = await caches.open(CACHE)
    const here = (await cache.keys()).map(pathOf)
    const missing = BOOKS.filter((book) => !here.includes(this.file(book)))
    const left = [...missing.filter(({ part }) => part === "new"), ...missing.filter(({ part }) => part === "old")]
    let books = BOOKS.length - left.length
    this.change({ books })

    const row = async () => {
      for (let book = left.shift(); book; book = left.shift()) {
        await this.getBook(book, cache, mine.signal)
        if (mine.signal.aborted) return
        this.change({ books: ++books })
      }
    }
    await Promise.all([row(), row(), row()])

    // The page with all the books, for finding one of them.
    void keepOnPhone("/bible")
    // What's left of an older version.
    const files = BOOKS.map(this.file)
    for (const file of await cache.keys()) if (this.isMine(pathOf(file)) && !files.includes(pathOf(file))) await cache.delete(file)
  }

  /** What's here already. If that's only some of it, somebody asked for all of it, so it goes on. */
  readonly look = async () => {
    if (this.work || !("caches" in window)) return
    const files = (await (await caches.open(CACHE)).keys()).map(pathOf).filter(this.isMine)
    const books = BOOKS.filter((book) => files.includes(this.file(book))).length
    this.change({ books })
    if (files.length > 0 && books < BOOKS.length) await this.get()
  }

  async remove() {
    this.work?.abort()
    this.work = null
    if (await caches.has(CACHE)) {
      const cache = await caches.open(CACHE)
      const files = await cache.keys()
      const others = files.filter((file) => !this.isMine(pathOf(file)))
      if (others.length === 0) await caches.delete(CACHE)
      else await Promise.all(files.filter((file) => this.isMine(pathOf(file))).map((file) => cache.delete(file)))
    }
    this.change({ books: 0, coming: false, stopped: null })
  }
}

const keepers = new Map<OurVersion, Keeper>()
function keeperOf(version: OurVersion): Keeper {
  const keeper = keepers.get(version) ?? new Keeper(version)
  keepers.set(version, keeper)
  return keeper
}

/** Called from a tap: some browsers only promise to hold on to things when someone asks. */
export async function keepWholeBible(version: OurVersion = FIRST) {
  void navigator.storage?.persist?.()
  await keeperOf(version).get()
}

export const removeWholeBible = (version: OurVersion = FIRST) => keeperOf(version).remove()

/** A chapter from this phone, in the Bible they asked for or else in another one that's here. Null when it isn't. */
export async function readKept(book: Book, number: number, wanted: OurVersion = FIRST): Promise<{ text: ChapterText; version: OurVersion } | null> {
  const cache = await caches.open(CACHE)
  const files = (await cache.keys()).filter((one) => pathOf(one).endsWith(`/${book.slug}`))
  for (const version of [wanted, ...OURS.map(({ id }) => id).filter((id) => id !== wanted)]) {
    const file = files.find((one) => pathOf(one).startsWith(`/bible/data/${version}-`))
    const text = file && chapterOf((await (await cache.match(file))!.json()) as BookFile, number)
    if (text) return { text, version }
  }
  return null
}

/** How much of it is here. While this is on screen, a download that was interrupted goes on by itself. */
export function useWholeBible(version: OurVersion = FIRST): WholeBible {
  const { subscribe, now: read, look } = keeperOf(version)
  const now = useSyncExternalStore(subscribe, read, () => NOT_LOOKED)
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && void look()
    again()
    window.addEventListener("online", again)
    document.addEventListener("visibilitychange", again)
    return () => {
      window.removeEventListener("online", again)
      document.removeEventListener("visibilitychange", again)
    }
  }, [look])
  useEffect(() => {
    if (now.stopped !== "no signal") return
    const timer = setTimeout(look, TRY_AGAIN_MS)
    return () => clearTimeout(timer)
  }, [now, look])
  return now
}

const onAny = (listener: () => void) => {
  const stops = OURS.map(({ id }) => keeperOf(id).subscribe(listener))
  return () => stops.forEach((stop) => stop())
}
/** As one string, so that nothing is drawn again while it stays the same. */
const booksOfEach = () => OURS.map(({ id }) => keeperOf(id).now().books ?? 0).join(" ")

/** Which of our Bibles is here, and how many of its books: the one there's most of, or theirs when it's a draw. */
export function useBibleHere(mine: OurVersion): { version: OurVersion; books: number } {
  const each = useSyncExternalStore(onAny, booksOfEach, () => "").split(" ").map(Number)
  useEffect(() => OURS.forEach(({ id }) => void keeperOf(id).look()), [])
  const all = OURS.map(({ id }, i) => ({ version: id, books: each[i] ?? 0 }))
  const own = all.find(({ version }) => version === mine)!
  return all.reduce((most, one) => (one.books > most.books ? one : most), own)
}
