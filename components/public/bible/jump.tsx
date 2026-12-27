"use client"

import { useState } from "react"
import { BookList, ChapterNumbers } from "@/components/public/bible/books"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import { bookByCode, type Book } from "@/lib/bible/books"
import { formatRef, type Ref } from "@/lib/bible/refs"
import type { VersionId } from "@/lib/bible/versions"

/** The chapter's name, which opens the way to any other. */
export function Jump({ here, version }: { here: Ref; version?: VersionId }) {
  const [open, setOpen] = useState(false)
  /** The book whose chapters are showing. Null for all the books. */
  const [book, setBook] = useState<Book | null>(null)

  function show() {
    const reading = bookByCode(here.book)
    setBook(reading.chapters > 1 ? reading : null)
    setOpen(true)
  }

  return (
    <>
      <h1 className="min-w-0">
        <button
          type="button"
          aria-haspopup="dialog"
          onClick={show}
          className="-mx-2 flex min-h-14 items-center gap-2 rounded-lg px-2 text-left text-[min(1.75rem,9vw)] font-black leading-none tracking-[-0.025em] !-outline-offset-4 [overflow-wrap:anywhere]"
        >
          {formatRef(here)}
          <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-1 size-5 shrink-0 print:hidden">
            <path d="M3 5.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="sr-only">Choose another chapter</span>
        </button>
      </h1>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={book ? book.name : "Choose a book"}
        footer={
          book && (
            <Button variant="outline" className="w-full" onClick={() => setBook(null)}>
              Another book
            </Button>
          )
        }
      >
        {book ? (
          <ChapterNumbers key={book.code} book={book} version={version} here={book.code === here.book ? here.chapter : undefined} onHere={() => setOpen(false)} />
        ) : (
          <BookList version={version} onPick={setBook} />
        )}
      </Sheet>
    </>
  )
}
