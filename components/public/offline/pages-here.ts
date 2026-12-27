"use client"

import type { StudyBrief } from "@/lib/api-types"
import { bookBySlug } from "@/lib/bible/books"
import { formatRef, wholeChapter } from "@/lib/bible/refs"

/** What public/sw.js has kept on this phone, to choose from. What was opened last comes first. */
export interface PagesHere {
  chapters: { href: string; name: string }[]
  lessons: (Pick<StudyBrief, "slug" | "title" | "passage"> & { href: string })[]
  /** Addresses of plans and of their days. */
  plans: string[]
  /** The page with all the books. */
  books: boolean
}

/** A lesson says what it's called at the top of its page, for the browser's tab. */
async function lessonIn(cache: Cache, path: string) {
  const page = new DOMParser().parseFromString(await (await cache.match(path))!.text(), "text/html")
  const about = page.querySelector<HTMLMetaElement>("meta[name=description]")?.content ?? ""
  return { href: path, slug: path.split("/")[2], title: page.title.replace(/ · CTJCC Marikina$/, ""), passage: about.split(". ")[0] }
}

/** The pages, and where they are. What was opened last comes first. */
async function kept(): Promise<{ cache: Cache; paths: string[] } | null> {
  const name = (await caches.keys()).find((one) => one.startsWith("ctj-pages"))
  if (!name) return null
  const cache = await caches.open(name)
  return { cache, paths: (await cache.keys()).map(({ url }) => new URL(url).pathname).reverse() }
}

/** A chapter that was read here in another Bible than the one in this address: /bible/john/3 for /bible/john/3/kjv. */
export async function readInAnother(address: string): Promise<string | null> {
  const chapter = address.replace(/\/[a-z]+$/, "")
  return (await kept())?.paths.find((path) => path !== address && (path === chapter || path.startsWith(`${chapter}/`))) ?? null
}

export async function pagesHere(): Promise<PagesHere> {
  const here = await kept()
  if (!here) return { chapters: [], lessons: [], plans: [], books: false }
  const { cache, paths } = here
  const chapters = paths.flatMap((href) => {
    const [, slug, number, version] = /^\/bible\/([a-z0-9-]+)\/(\d+)(?:\/([a-z]+))?$/.exec(href) ?? []
    const book = bookBySlug(slug)
    return book ? [{ href, name: `${formatRef(wholeChapter(book, Number(number)))}${version ? ` ${version.toUpperCase()}` : ""}` }] : []
  })
  // The others are a tap away, on the Study page.
  const isHere = (path: string) => /^\/study\/[a-z0-9-]+$/.test(path) || (/^\/study\/[a-z0-9-]+\/lead$/.test(path) && !paths.includes(path.slice(0, -"/lead".length)))
  const lessons = await Promise.all(paths.filter(isHere).slice(0, 5).map((path) => lessonIn(cache, path)))
  return { chapters, lessons, plans: paths.filter((path) => path.startsWith("/study/plans/")), books: paths.includes("/bible") }
}
