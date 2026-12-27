"use client"

import { useEffect, useState } from "react"
import { BackLink } from "@/components/public/bible/back-link"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { readInAnother } from "@/components/public/offline/pages-here"
import { readKept } from "@/components/public/offline/whole-bible"
import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"
import { bookBySlug } from "@/lib/bible/books"
import type { ChapterText } from "@/lib/bible/chapter"
import { formatRef, wholeChapter, type Ref } from "@/lib/bible/refs"
import { FIRST, isOurs, versionById, VERSIONS, type OurVersion, type VersionId } from "@/lib/bible/versions"
import { heardBack } from "@/lib/signal"

/** The chapter that the address asks for, out of the whole Bible on this phone. */
async function look(): Promise<{ here: Ref; text: ChapterText; version: OurVersion; asked: VersionId } | null> {
  const [, slug, number, name] = /^\/bible\/([a-z0-9-]+)\/(\d+)(?:\/([a-z]+))?$/.exec(window.location.pathname) ?? []
  const book = bookBySlug(slug)
  const asked = VERSIONS.find(({ id }) => id === name)?.id ?? FIRST
  const found = book && (await readKept(book, Number(number), isOurs(asked) ? asked : FIRST))
  return found ? { here: wholeChapter(book, found.text.number), ...found, asked } : null
}

/** When they've only read it in another Bible, that page is on this phone, with an address of its own. */
async function open() {
  const found = await look()
  const read = found ? null : await readInAnother(window.location.pathname)
  if (!read) return found
  window.location.replace(read + window.location.search)
}

/** What public/sw.js shows for a chapter when there's no signal. The address stays, and it looks the way it always does. */
export function Reader({ notHere }: { notHere: React.ReactNode }) {
  const [found, setFound] = useState<Awaited<ReturnType<typeof look>>>()
  useEffect(() => {
    heardBack(false)
    open().then(setFound, () => setFound(null))
  }, [])
  useEffect(() => {
    if (found) document.title = `${formatRef(found.here)} · CTJCC Marikina`
  }, [found])

  if (found === null) return notHere
  if (found) {
    const { asked, version, ...chapter } = found
    const note = asked !== version && `The ${versionById(asked).short} ${isOurs(asked) ? "isn't on this phone" : "needs signal"}, so this is the ${versionById(version).short}.`
    return <ChapterPage {...chapter} version={version} readsIn={asked} note={note} />
  }
  return (
    <PublicShell tab="bible" wide back={<BackLink href="/bible">Bible</BackLink>} action={null} className="mx-auto w-full lg:max-w-2xl">
      <div role="status" className="space-y-3 pt-3">
        <span className="sr-only">Opening the chapter</span>
        <Skeleton className="mb-8 h-8 w-40" />
        {["w-full", "w-11/12", "w-full", "w-3/4"].map((width) => (
          <Skeleton key={width} className={`h-5 ${width}`} />
        ))}
      </div>
    </PublicShell>
  )
}
