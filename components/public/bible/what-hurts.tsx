import Link from "next/link"
import { InOtherWords, SearchResults } from "@/components/public/bible/results"
import { GetHelp } from "@/components/public/pray/get-help"
import { Button } from "@/components/ui/button"
import type { Book } from "@/lib/bible/books"
import type { Results } from "@/lib/bible/search"
import type { InOtherWords as InOtherWordsFound } from "@/lib/bible/word-for-word"

/**
 * For somebody who types what hurts into the Bible's search box: "suicide",
 * "gusto ko na mamatay". The numbers come first, then a place to say it and
 * psalms to pray. Under them are a few verses to hold on to, when many look for
 * those. Or else whoever is only looking for the word finds it at the end.
 */
export function WhatHurts({ q, part, results, inOthers }: { q: string; part?: Book["part"]; results: Results; inOthers: InOtherWordsFound[] }) {
  const count = results.topic ? 0 : results.total.old + results.total.new
  return (
    <>
      <section aria-labelledby="hurts" className="space-y-4">
        <h2 id="hurts" className="title-lg">
          Is this about you?
        </h2>
        <WhereToGo q={q} />
      </section>
      {results.topic && <SearchResults q={q} part={part} results={{ ...results, verses: [], total: { old: 0, new: 0 } }} />}
      {count + inOthers.length > 0 && (
        <details className="group rounded-2xl border-2 border-border px-4 py-1 [&_summary]:min-h-11">
          <summary className="flex cursor-pointer items-center font-extrabold">Verses with “{q}”</summary>
          <div className="space-y-7 pb-3 pt-1">
            {inOthers.map((other) => (
              <InOtherWords key={other.version} {...other} />
            ))}
            {count > 0 && <SearchResults q={q} part={part} results={{ ...results, byHeart: [], close: [] }} />}
          </div>
        </details>
      )}
    </>
  )
}

/** Beside the verses, for words that are in the Bible too: "no one knows", "worthless". Most of those who type them came for a verse. */
export function IsItYou({ q }: { q: string }) {
  return (
    <details className="group rounded-2xl border-2 border-edge bg-card px-4 py-1">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 py-1.5 font-extrabold">
        <span>
          Is this about you? <span className="link">See who you can call.</span>
        </span>
      </summary>
      <div className="space-y-4 pb-4 pt-2">
        <WhereToGo q={q} />
      </div>
    </details>
  )
}

const WhereToGo = ({ q }: { q: string }) => (
  <>
    <GetHelp words={q}>
      <p>God is near to people who are hurting, and we&apos;d like to be. Our leaders aren&apos;t told what you type here, so please tell someone.</p>
    </GetHelp>
    <div className="grid gap-2.5 sm:grid-cols-two">
      <Button size="lg" variant="outline" asChild>
        <Link href="/pray">Tell our leaders, without your name</Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link href="/study/plans/psalms-for-hard-days">Psalms for hard days</Link>
      </Button>
    </div>
  </>
)
