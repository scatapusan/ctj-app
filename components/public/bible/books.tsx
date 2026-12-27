"use client"

import Link, { useLinkStatus } from "next/link"
import { useEffect, useRef } from "react"
import { useMyBible } from "@/components/public/bible/my-bible"
import { BOOKS, bookByCode, type Book } from "@/lib/bible/books"
import { refHref, wholeChapter } from "@/lib/bible/refs"
import { inVersion, type VersionId } from "@/lib/bible/versions"
import { cn } from "@/lib/utils"

/** In the Bible's own order, with a word about what kind of books they are for someone who has never opened one. */
const PARTS = [
  {
    title: "New Testament",
    shelves: [
      { about: "Jesus and the first church", from: "MAT", to: "ACT", spine: "bg-primary text-primary-foreground" },
      { about: "Letters", from: "ROM", to: "REV", spine: "bg-river" },
    ],
  },
  {
    title: "Old Testament",
    shelves: [
      { about: "How it all began", from: "GEN", to: "DEU", spine: "bg-coral" },
      { about: "The story of Israel", from: "JOS", to: "EST", spine: "bg-leather" },
      { about: "Songs and wisdom", from: "JOB", to: "SNG", spine: "bg-primary text-primary-foreground" },
      { about: "Prophets", from: "ISA", to: "MAL", spine: "bg-river" },
    ],
  },
]
const booksFrom = (from: string, to: string) => BOOKS.slice(BOOKS.indexOf(bookByCode(from)), BOOKS.indexOf(bookByCode(to)) + 1)

/** All 66. Each is a link to its first chapter, so it works before our code arrives; after that, tapping one shows its chapters. */
export function BookList({ version, onPick }: { /** The one they're reading in. Without it, the one this phone reads in. */ version?: VersionId; onPick: (book: Book) => void }) {
  const mine = useMyBible()
  return (
    <div className="space-y-9">
      {PARTS.map(({ title, shelves }) => (
        <section key={title}>
          <h2 className="title-lg">{title}</h2>
          {shelves.map(({ about, from, to, spine }) => (
            <div key={about} className="mt-3">
              <h3 className="mb-2 text-[0.9375rem] font-bold text-muted-foreground">{about}</h3>
              <ul className="grid grid-cols-two gap-2 sm:grid-cols-3">
                {booksFrom(from, to).map((book) => (
                  <li key={book.code}>
                    <Link
                      href={inVersion(refHref(wholeChapter(book, 1)), version ?? mine)}
                      prefetch={false}
                      aria-haspopup={book.chapters > 1 ? "dialog" : undefined}
                      onClick={(event) => {
                        if (book.chapters === 1 || event.metaKey || event.ctrlKey || event.shiftKey) return
                        event.preventDefault()
                        onPick(book)
                      }}
                      className="flex h-full min-h-[52px] items-stretch overflow-hidden rounded-lg border-2 border-edge bg-card font-bold leading-tight hover:bg-secondary active:bg-secondary"
                    >
                      <span aria-hidden="true" className={cn("w-2.5 shrink-0 border-r-2 border-edge", spine)} />
                      <span className="min-w-0 self-center break-words px-2.5 py-1.5">{book.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}

/** One book's chapters, big enough for a thumb. */
export function ChapterNumbers({ book, here, version, onHere }: { book: Book; /** The one they're reading. */ here?: number; version?: VersionId; onHere?: () => void }) {
  const mine = useMyBible()
  const current = useRef<HTMLLIElement>(null)
  useEffect(() => {
    // Psalm 119 is far down its list.
    current.current?.scrollIntoView({ block: "center" })
  }, [])
  return (
    <ul aria-label={`Chapters of ${book.name}`} className="grid grid-cols-5 gap-2 sm:grid-cols-8">
      {Array.from({ length: book.chapters }, (_, i) => i + 1).map((chapter) => (
        <li key={chapter} ref={chapter === here ? current : undefined}>
          <Link
            href={inVersion(refHref(wholeChapter(book, chapter)), version ?? mine)}
            prefetch={false}
            aria-current={chapter === here ? "page" : undefined}
            onClick={chapter === here ? onHere : undefined}
            className="block rounded-lg"
          >
            <ChapterNumber on={chapter === here}>{chapter}</ChapterNumber>
          </Link>
        </li>
      ))}
    </ul>
  )
}

/** Lights up as soon as it's tapped, because on weak signal the chapter itself takes a while. */
function ChapterNumber({ on, children }: { on: boolean; children: number }) {
  const { pending } = useLinkStatus()
  return (
    <span
      className={cn(
        "flex min-h-[52px] items-center justify-center rounded-lg border-2 text-[min(1.125rem,24px)] font-extrabold tabular-nums",
        on || pending ? "border-foreground bg-primary text-primary-foreground" : "border-border bg-card hover:border-foreground active:bg-secondary",
      )}
    >
      {children}
    </span>
  )
}
