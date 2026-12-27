"use client"

import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { loadIn } from "@/components/public/bible/load-in"
import { TappablePassage } from "@/components/public/bible/tappable"
import { useReady } from "@/components/public/check-in/use-ready"
import { numbersOf } from "@/lib/bible/chapter"
import { isInsteadOf, verseToGoOnFrom } from "@/lib/bible/go-on-from"
import { keep, kept } from "@/lib/bible/on-this-phone"
import { chapterBeside, formatRef, isMarked, refHref, type Ref } from "@/lib/bible/refs"
import type { ChapterText, Verse } from "@/lib/bible/text"
import { FIRST, inVersion, versionById, whyInstead, type VersionId } from "@/lib/bible/versions"

/**
 * The bar at the top lies over the words. A long name, a narrow phone or big
 * letters give it a second row, so it says how high it is, and whatever goes to
 * a verse stops short of it.
 */
const sayHowHigh = () => {
  const bar = document.querySelector<HTMLElement>("[data-top-bar]")
  if (bar) document.documentElement.style.setProperty("--top-bar", `${bar.offsetHeight}px`)
}

/**
 * Runs as the page is read, so a link to verse 16 opens there without waiting
 * for our code. When the font arrives every line moves, and an older iPhone
 * doesn't make up for that by itself, so it goes there once more.
 */
const straightAway = `(function () {
  function sayHowHigh() {
    var bar = document.querySelector("[data-top-bar]")
    if (bar) document.documentElement.style.setProperty("--top-bar", bar.offsetHeight + "px")
  }
  sayHowHigh()
  var first = /[?&]v=(\\d+)/.exec(location.search)
  var verse = first && document.querySelector('[data-verse="' + first[1] + '"]')
  if (!verse) return
  verse.scrollIntoView()
  var there = window.scrollY
  document.fonts.ready.then(function () {
    sayHowHigh()
    if (window.scrollY === there) verse.scrollIntoView()
  })
})()`

/** A link to verse 4 is also about 'verse 3-4'. */
const isAnyMarked = (v: string, verse: Verse) => numbersOf(verse).some((n) => isMarked(v, n))

/** A link to Matthew 17:21, from somebody who reads the King James. Without this they'd be at the top, wondering. */
function NoSuchVerse({ here, text, version, verse }: { here: Ref; text: ChapterText; version: VersionId; verse: number }) {
  const last = numbersOf(text.verses.at(-1)!).at(-1)!
  return (
    <p role="status" className="mb-5 rounded-xl border-2 border-dashed border-edge bg-secondary px-4 py-3 font-bold leading-snug">
      {verse > last ? (
        `${formatRef(here)} ends at verse ${last}.`
      ) : (
        <>
          There&apos;s no verse {verse} in the {versionById(version).short}. The oldest copies of the Bible don&apos;t have it.{" "}
          <Link
            href={inVersion(refHref({ ...here, verse, toVerse: verse }), "kjv")}
            prefetch={false}
            onClick={(event) => {
              if (event.currentTarget.pathname !== window.location.pathname) return
              event.preventDefault()
              void loadIn("kjv")
            }}
            className="link"
          >
            Read it in the King James
          </Link>
        </>
      )}
    </p>
  )
}

/**
 * A whole chapter. What a link marks in it (?v=16-18) is only known here: the
 * page itself is the same for everybody, so that it can be made once and kept.
 */
export function Chapter({ here, text, version = FIRST }: { here: Ref; text: ChapterText; version?: VersionId }) {
  const [marked, setMarked] = useState("")
  /** Without signal, the one they asked for wasn't here. */
  const [wantedIn, setWantedIn] = useState<VersionId | null>(null)
  useEffect(() => setWantedIn((now) => now ?? isInsteadOf()), [])
  const arrived = useReady()
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sayHowHigh()
    // With the real letters the name may need a second row.
    void document.fonts?.ready.then(sayHowHigh)
    window.addEventListener("resize", sayHowHigh)
    return () => {
      window.removeEventListener("resize", sayHowHigh)
      document.documentElement.style.removeProperty("--top-bar")
    }
  }, [here])

  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get("v") ?? ""
    setMarked(v)
    const first = text.verses.find((verse) => isAnyMarked(v, verse))
    const goOnFrom = verseToGoOnFrom()
    if (goOnFrom) goOnFrom.scrollIntoView()
    // Further down, they're there already, or have gone somewhere else by themselves.
    else if (first && window.scrollY === 0) document.querySelector(`[data-verse="${first.n}"]`)?.scrollIntoView()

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

  const wanted = Number(/^\d+/.exec(marked)?.[0])
  const isMissing = wanted > 0 && !text.verses.some((verse) => isAnyMarked(marked, verse))
  return (
    <>
      {wantedIn && wantedIn !== version && (
        <p role="status" className="mb-5 rounded-xl border-2 border-dashed border-edge bg-secondary px-4 py-3 font-bold leading-snug">
          {whyInstead(wantedIn, version)}
        </p>
      )}
      {isMissing && <NoSuchVerse here={here} text={text} version={version} verse={wanted} />}
      <TappablePassage book={here.book} parts={[text]} version={version} isMarked={(verse) => isAnyMarked(marked, verse)} />
      <div ref={end} />
      {!arrived && <script dangerouslySetInnerHTML={{ __html: straightAway }} />}
    </>
  )
}
