"use client"

import { useState } from "react"
import { useInTagalog } from "@/components/public/bible/in-either"
import { VersePicture } from "@/components/public/study/verse-picture"
import { Button } from "@/components/ui/button"
import { langOf, TAGALOG } from "@/lib/bible/versions"
import { cn } from "@/lib/utils"

/** What the button does next: from all of it showing, to some words gone, to more gone, to first letters only, and back. */
const NEXT = ["Hide some words", "Hide more words", "Only the first letters", "Show it all again"]
const FIRST_LETTERS = 3

/** 'vine;' is a word with something after it. Only the word gets hidden. */
const WORD = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u

/**
 * A verse to learn by heart: a game for one person or a whole table, with no
 * score. Every third word goes first, so there is always one beside a gap to
 * hold on to, and the next round starts with other words. Otherwise people
 * would learn the gaps.
 */
export function MemoryVerse({ verse, text, tagalog }: { verse: string; text: string; /** The same verse in Tagalog, for whoever has the lesson in Tagalog. */ tagalog?: string }) {
  const inTagalog = useInTagalog() && tagalog !== undefined
  const [{ step, round }, setAt] = useState({ step: 0, round: 0 })
  const next = () => setAt(step === FIRST_LETTERS ? { step: 0, round: round + 1 } : { step: step + 1, round })

  return (
    <section aria-labelledby="verse" className="print:break-inside-avoid">
      <h2 id="verse" className="title-lg">
        Memory verse
      </h2>
      <figure className="mt-3">
        <blockquote lang={inTagalog ? langOf(TAGALOG) : undefined} aria-live="polite" aria-atomic="true" className="text-[1.5rem] font-extrabold leading-[1.45] print:text-lg">
          {(inTagalog ? tagalog : text).split(/\s+/).map((word, i) => (
            <span key={i}>{step === 0 || (i + round) % 3 >= step ? word : <Hidden word={word} firstLetter={step === FIRST_LETTERS} />} </span>
          ))}
        </blockquote>
        <figcaption className="mt-2 text-[1.0625rem] font-bold text-muted-foreground">
          {verse}
          {inTagalog && " (ASND)"}
        </figcaption>
      </figure>
      <p className="mt-4 text-[0.9375rem] text-muted-foreground print:hidden">Say it out loud. Then hide some words, and say it again.</p>
      <div className="mt-3 grid gap-2.5 sm:flex sm:flex-wrap print:hidden">
        <Button variant="outline" size="lg" onClick={next} className="sm:min-w-56">
          {NEXT[step]}
        </Button>
        <VersePicture key={String(inTagalog)} verse={verse} version={inTagalog ? TAGALOG : undefined} size="lg" />
      </div>
    </section>
  )
}

/** It keeps its place, so nothing on the line moves. A screen reader says "blank". */
function Hidden({ word, firstLetter }: { word: string; firstLetter: boolean }) {
  const [, before, core, after] = word.match(WORD)!
  if (!core) return word
  const [first, ...rest] = core
  return (
    <>
      {before}
      <span aria-hidden="true" className="select-none border-b-[3px] border-edge">
        <span className={cn(!firstLetter && "text-transparent")}>{first}</span>
        <span className="text-transparent">{rest.join("")}</span>
      </span>
      <span className="sr-only">{firstLetter ? `${first}, blank` : "blank"}</span>
      {after}
    </>
  )
}
