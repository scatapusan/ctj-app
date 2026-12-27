"use client"

import { useCallback, useState } from "react"
import { ChosenBar } from "@/components/public/bible/chosen-bar"
import { Passage } from "@/components/public/bible/passage"
import { bookByCode } from "@/lib/bible/books"
import { wholeChapter } from "@/lib/bible/refs"
import type { ChapterText } from "@/lib/bible/text"
import { FIRST, type VersionId } from "@/lib/bible/versions"

/** Bible text whose verses can be tapped, to copy them, share them or make a picture. From one part at a time. */
export function TappablePassage({
  book,
  parts,
  version = FIRST,
  isMarked,
}: {
  book: string
  parts: ChapterText[]
  version?: VersionId
  isMarked?: (verse: number) => boolean
}) {
  const [chosen, setChosen] = useState<{ part: ChapterText; verses: number[] } | null>(null)
  const clear = useCallback(() => setChosen(null), [])

  function tap(part: ChapterText, verse: number) {
    const before = chosen?.part === part ? chosen.verses : []
    const verses = before.includes(verse) ? before.filter((one) => one !== verse) : [...before, verse]
    setChosen(verses.length > 0 ? { part, verses } : null)
  }

  return (
    <>
      <p className="mb-3 text-sm text-muted-foreground print:hidden">Tap a verse to copy it, share it, or make a picture.</p>
      <Passage
        parts={parts}
        isMarked={isMarked}
        choosing={{ isChosen: (part, verse) => chosen?.part === part && chosen.verses.includes(verse), onTap: tap }}
      />
      {chosen && <ChosenBar here={wholeChapter(bookByCode(book), chosen.part.number)} text={chosen.part} version={version} chosen={chosen.verses} onClear={clear} />}
    </>
  )
}
