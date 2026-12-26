"use client"

import { useState } from "react"
import { BookList, ChapterNumbers } from "@/components/public/bible/books"
import { Sheet } from "@/components/ui/sheet"
import type { Book } from "@/lib/bible/books"

/** Every book on the page itself. Tapping one asks which chapter. */
export function Bookshelf() {
  const [book, setBook] = useState<Book | null>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <BookList
        onPick={(picked) => {
          setBook(picked)
          setOpen(true)
        }}
      />
      <Sheet open={open} onClose={() => setOpen(false)} title={book?.name}>
        {book && <ChapterNumbers book={book} />}
      </Sheet>
    </>
  )
}
