import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BackLink } from "@/components/public/bible/back-link"
import { Bookshelf } from "@/components/public/bible/bookshelf"
import { CarryOn } from "@/components/public/bible/carry-on"
import { Find } from "@/components/public/bible/find"
import { BookFound, Places, SameNamed, SearchResults } from "@/components/public/bible/results"
import { IsItYou, WhatHurts } from "@/components/public/bible/what-hurts"
import { WholeBibleCard } from "@/components/public/offline/whole-bible-card"
import { PublicShell } from "@/components/public/shell"
import { findBook, nearestBook, sameNamed, type Book } from "@/lib/bible/books"
import { helpFor } from "@/lib/bible/hurts"
import { lookUp } from "@/lib/bible/look-up"
import { isOnePage, lookUpHref } from "@/lib/bible/refs"
import { isSomeone, searchBible } from "@/lib/bible/search"
import { planBriefs } from "@/lib/studies/plans"

interface Props {
  searchParams: Promise<{ q?: string | string[]; in?: string | string[] }>
}

/** Nobody remembers a longer verse than this. */
const LONGEST = 200

async function asked({ searchParams }: Props) {
  const { q, in: part } = await searchParams
  return {
    q: String(q ?? "").slice(0, LONGEST).trim(),
    part: part === "new" || part === "old" ? part : undefined,
  } as const
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { q } = await asked(props)
  return { title: q ? `“${q}” in the Bible` : "Bible", description: "Read the Bible, or find a verse by a word you remember." }
}

export default async function BiblePage(props: Props) {
  const { q, part } = await asked(props)
  if (!q) {
    return (
      <PublicShell tab="bible" wide>
        <h1 className="title-xl mb-4">Bible</h1>
        <div className="space-y-5 lg:max-w-2xl">
          <Find q="" longest={LONGEST} />
          <CarryOn plans={planBriefs.map(({ slug, title, days }) => ({ slug, title, days }))} />
          <WholeBibleCard />
        </div>
        <div className="mt-9">
          <Bookshelf />
        </div>
        <p className="mt-9 text-sm text-muted-foreground">
          The words are from the Berean Bible (BSB), which is free for everyone. At the end of a chapter you can open the same one in the NIV or in
          Tagalog.
        </p>
      </PublicShell>
    )
  }

  // 'Mark' may be the book or just a word, so that one gets both. 'Jude' has one chapter to open. 'Judas' is Jude in Tagalog, and more often somebody else.
  const named = findBook(q)
  const places = named && (named.chapters > 1 || named.name.toLowerCase() !== q.toLowerCase()) ? null : await lookUp(q)
  const refs = places?.map(({ ref }) => ref)
  if (refs && isOnePage(refs) && places!.every(({ begins }) => begins)) redirect(lookUpHref(refs))

  return (
    <PublicShell tab="bible" wide back={<BackLink href="/bible">All the books</BackLink>}>
      <h1 className="sr-only">Find a verse</h1>
      <div className="space-y-7 lg:max-w-2xl">
        <Find key={q} q={q} longest={LONGEST} />
        {places ? <Places places={places} /> : await findWords(q, part, named)}
      </div>
    </PublicShell>
  )
}

/** Not a place in the Bible, so it's a book, or words to look for. */
async function findWords(q: string, part: Book["part"] | undefined, named: Book | null) {
  const results = await searchBible(q, part)
  // Somebody types what hurts into the first box they see. A search would say "check the spelling", or show the worst story with that word in it.
  const help = named ? null : helpFor(q, results)
  if (help === "first") return <WhatHurts q={q} part={part} results={results} />
  // They want a chapter that the book doesn't have.
  const beyond = named || isSomeone(q) ? null : nearestBook(q.replace(/[\d\s:.,;–-]+$/, ""))
  if (beyond && /\d/.test(q)) return <BookFound book={beyond} beyond />
  // 'Easter' is nowhere in it, but it has verses of its own. So it isn't a slip in Esther.
  const nothing = results.total.old + results.total.new === 0 && (named ? !results.topic : results.byHeart.length === 0)
  // A slip in a book's name, and there's no verse with what they typed in it.
  const book = named ?? (nothing || (results.instead && !results.topic) ? beyond : null)
  return (
    <>
      {help === "beside" && <IsItYou q={q} />}
      {book ? <BookFound book={book} /> : <SameNamed books={sameNamed(q)} />}
      {/* New ones, not the old ones with other words in them: on a page that Chrome translates, those wouldn't change. */}
      {!(nothing && book) && <SearchResults key={`${q} ${part}`} q={q} part={part} results={results} />}
    </>
  )
}
