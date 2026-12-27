import Link from "next/link"
import { SearchResults } from "@/components/public/bible/results"
import { GetHelp } from "@/components/public/pray/get-help"
import { Button } from "@/components/ui/button"
import type { Book } from "@/lib/bible/books"
import type { Results } from "@/lib/bible/search"

/**
 * For somebody who types what hurts into the Bible's search box: "suicide",
 * "gusto ko na mamatay". The numbers come first, then a place to say it and
 * psalms to pray. Whoever is only looking for the word finds it at the end.
 */
export function WhatHurts({ q, part, results }: { q: string; part?: Book["part"]; results: Results }) {
  const count = results.total.old + results.total.new
  return (
    <>
      <section aria-labelledby="hurts" className="space-y-4">
        <h2 id="hurts" className="title-lg">
          Is this about you?
        </h2>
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
      </section>
      {count > 0 && (
        <details className="group rounded-2xl border-2 border-border px-4 py-1 [&_summary]:min-h-11">
          <summary className="flex cursor-pointer items-center font-extrabold">Verses with “{q}”</summary>
          <div className="pb-3 pt-1">
            <SearchResults q={q} part={part} results={{ ...results, byHeart: [], close: [] }} />
          </div>
        </details>
      )}
    </>
  )
}
