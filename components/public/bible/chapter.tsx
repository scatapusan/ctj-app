"use client"

import { useEffect, useRef, useState } from "react"
import { TappablePassage } from "@/components/public/bible/tappable"
import { useReady } from "@/components/public/check-in/use-ready"
import { keep, kept } from "@/lib/bible/on-this-phone"
import { chapterBeside, formatRef, isMarked, type Ref } from "@/lib/bible/refs"
import type { ChapterText } from "@/lib/bible/text"
import type { VersionId } from "@/lib/bible/versions"

/**
 * Runs as the page is read, so a link to verse 16 opens there without waiting
 * for our code. When the font arrives every line moves, and an older iPhone
 * doesn't make up for that by itself, so it goes there once more.
 */
const straightAway = `(function () {
  var first = /[?&]v=(\\d+)/.exec(location.search)
  var verse = first && document.querySelector('[data-verse="' + first[1] + '"]')
  if (!verse) return
  verse.scrollIntoView()
  var there = window.scrollY
  document.fonts.ready.then(function () {
    if (window.scrollY === there) verse.scrollIntoView()
  })
})()`

/**
 * A whole chapter. What a link marks in it (?v=16-18) is only known here: the
 * page itself is the same for everybody, so that it can be made once and kept.
 */
export function Chapter({ here, text, version }: { here: Ref; text: ChapterText; version?: VersionId }) {
  const [marked, setMarked] = useState("")
  const arrived = useReady()
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("v") ?? ""
    setMarked(v)
    const first = text.verses.find(({ n }) => isMarked(v, n))
    // Further down, they're there already, or have gone somewhere else by themselves.
    if (first && window.scrollY === 0) document.querySelector(`[data-verse="${first.n}"]`)?.scrollIntoView()

    // Looking something up isn't reading on, so it doesn't lose anyone's place. Whoever has none yet begins here.
    if (v && (v !== "all" || kept("ctj-bible"))) return
    keep("ctj-bible", formatRef(here))
    // Whoever gets to the end carries on with the next one.
    const watch = new IntersectionObserver(([{ isIntersecting }]) => {
      if (isIntersecting) keep("ctj-bible", formatRef(chapterBeside(here, 1) ?? here))
    })
    watch.observe(end.current!)
    return () => watch.disconnect()
  }, [here, text])

  return (
    <>
      <TappablePassage book={here.book} parts={[text]} version={version} isMarked={(verse) => isMarked(marked, verse)} />
      <div ref={end} />
      {!arrived && <script dangerouslySetInnerHTML={{ __html: straightAway }} />}
    </>
  )
}
