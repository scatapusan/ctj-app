"use client"

import { useEffect, useState } from "react"
import { BackLink } from "@/components/public/bible/back-link"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { readKept } from "@/components/public/offline/whole-bible"
import { PublicShell } from "@/components/public/shell"
import { Skeleton } from "@/components/ui/skeleton"
import { bookBySlug } from "@/lib/bible/books"
import type { ChapterText } from "@/lib/bible/chapter"
import { formatRef, wholeChapter, type Ref } from "@/lib/bible/refs"
import { heardBack } from "@/lib/signal"

/** The chapter that the address asks for, out of the whole Bible on this phone. */
async function look(): Promise<{ here: Ref; text: ChapterText } | null> {
  const [, slug, number] = /^\/bible\/([a-z0-9-]+)\/(\d+)$/.exec(window.location.pathname) ?? []
  const book = bookBySlug(slug)
  const text = book && (await readKept(book, Number(number)))
  return text ? { here: wholeChapter(book, text.number), text } : null
}

/** What public/sw.js shows for a chapter when there's no signal. The address stays, and it looks the way it always does. */
export function Reader({ notHere }: { notHere: React.ReactNode }) {
  const [found, setFound] = useState<Awaited<ReturnType<typeof look>>>()
  useEffect(() => {
    heardBack(false)
    look().then(setFound, () => setFound(null))
  }, [])
  useEffect(() => {
    if (found) document.title = `${formatRef(found.here)} · CTJCC Marikina`
  }, [found])

  if (found === null) return notHere
  if (found) return <ChapterPage {...found} />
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
