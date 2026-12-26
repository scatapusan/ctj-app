"use client"

import { useEffect, useSyncExternalStore } from "react"
import { keepOnPhone } from "@/components/public/offline/worker"
import { BOOKS, type Book } from "@/lib/bible/books"
import { bookFile, chapterOf, type BookFile, type ChapterText } from "@/lib/bible/chapter"

/**
 * The whole Bible on this phone, for whoever asked for it: a file for each book,
 * where public/sw.js looks for them when there's no signal.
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
let state = NOT_LOOKED
const listeners = new Set<() => void>()

function change(next: Partial<WholeBible>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

const pathOf = ({ url }: Request) => new URL(url).pathname

/** The download that's at work. */
let work: AbortController | null = null

/** One book, put where the others are. It gives up when the whole download does, and when nothing comes. */
async function getBook(book: Book, cache: Cache, all: AbortSignal) {
  const one = new AbortController()
  const stop = () => one.abort()
  all.addEventListener("abort", stop)
  const timer = setTimeout(stop, TOO_LONG_MS)
  try {
    // We keep it, so the browser needn't do that a second time.
    const answer = await fetch(bookFile(book), { cache: "no-store", signal: one.signal })
    if (!answer.ok) throw new Error(`${book.name} didn't load`)
    await cache.put(bookFile(book), answer)
  } finally {
    clearTimeout(timer)
    all.removeEventListener("abort", stop)
  }
}

/** Two tabs would each fetch all of it. The second one waits, and then finds that there's nothing left to do. */
const oneTabAtATime = (job: () => Promise<void>, signal: AbortSignal) =>
  "locks" in navigator ? navigator.locks.request(CACHE, { signal }, job) : job()

/** Book by book, from wherever it stopped. The New Testament first, for whoever loses the signal halfway. */
async function get() {
  if (work) return
  const mine = (work = new AbortController())
  change({ coming: true, stopped: null })
  try {
    await oneTabAtATime(() => getAll(mine), mine.signal)
  } catch (error) {
    if (!mine.signal.aborted) change({ stopped: error instanceof DOMException && error.name === "QuotaExceededError" ? "no room" : "no signal" })
    mine.abort()
  }
  if (work !== mine) return
  work = null
  change({ coming: false })
}

async function getAll(mine: AbortController) {
  const cache = await caches.open(CACHE)
  const here = (await cache.keys()).map(pathOf)
  const missing = BOOKS.filter((book) => !here.includes(bookFile(book)))
  const left = [...missing.filter(({ part }) => part === "new"), ...missing.filter(({ part }) => part === "old")]
  let books = BOOKS.length - left.length
  change({ books })

  async function row() {
    for (let book = left.shift(); book; book = left.shift()) {
      await getBook(book, cache, mine.signal)
      if (mine.signal.aborted) return
      change({ books: ++books })
    }
  }
  await Promise.all([row(), row(), row()])

  // The page with all the books, for finding one of them.
  void keepOnPhone("/bible")
  // What's left of an older version.
  const files = BOOKS.map(bookFile)
  for (const file of await cache.keys()) if (!files.includes(pathOf(file))) await cache.delete(file)
}

/** What's here already. If that's only some of it, somebody asked for all of it, so it goes on. */
async function look() {
  if (work || !("caches" in window)) return
  const files = (await (await caches.open(CACHE)).keys()).map(pathOf)
  const books = BOOKS.filter((book) => files.includes(bookFile(book))).length
  change({ books })
  if (files.length > 0 && books < BOOKS.length) await get()
}

/** Called from a tap: some browsers only promise to hold on to things when someone asks. */
export async function keepWholeBible() {
  void navigator.storage?.persist?.()
  await get()
}

export async function removeWholeBible() {
  work?.abort()
  work = null
  await caches.delete(CACHE)
  change({ books: 0, coming: false, stopped: null })
}

/** A chapter from this phone. Null when it isn't here. */
export async function readKept(book: Book, number: number): Promise<ChapterText | null> {
  const cache = await caches.open(CACHE)
  const file = (await cache.keys()).find((one) => pathOf(one).endsWith(`/${book.slug}`))
  return file ? chapterOf((await (await cache.match(file))!.json()) as BookFile, number) : null
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** How much of it is here. While this is on screen, a download that was interrupted goes on by itself. */
export function useWholeBible(): WholeBible {
  const now = useSyncExternalStore(
    subscribe,
    () => state,
    () => NOT_LOOKED,
  )
  useEffect(() => {
    const again = () => document.visibilityState === "visible" && void look()
    again()
    window.addEventListener("online", again)
    document.addEventListener("visibilitychange", again)
    return () => {
      window.removeEventListener("online", again)
      document.removeEventListener("visibilitychange", again)
    }
  }, [])
  useEffect(() => {
    if (now.stopped !== "no signal") return
    const timer = setTimeout(look, TRY_AGAIN_MS)
    return () => clearTimeout(timer)
  }, [now])
  return now
}
