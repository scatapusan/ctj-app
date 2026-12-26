import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BackLink } from "@/components/public/bible/back-link"
import { Bookshelf } from "@/components/public/bible/bookshelf"
import { CarryOn } from "@/components/public/bible/carry-on"
import { Find } from "@/components/public/bible/find"
import { BookFound, SearchResults } from "@/components/public/bible/results"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { PublicShell } from "@/components/public/shell"
import { findBook } from "@/lib/bible/books"
import { parseRefs, refsHref } from "@/lib/bible/refs"
import { searchBible } from "@/lib/bible/search"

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
      <StayWithoutSignal>
        <PublicShell tab="bible" wide>
          <h1 className="title-xl mb-4">Bible</h1>
          <div className="space-y-5 lg:max-w-2xl">
            <Find q="" longest={LONGEST} />
            <CarryOn />
          </div>
          <div className="mt-9">
            <Bookshelf />
          </div>
          <p className="mt-9 text-sm text-muted-foreground">
            The words are from the Berean Bible (BSB), which is free for everyone. At the end of a chapter you can open the same one in the NIV or in
            Tagalog.
          </p>
        </PublicShell>
      </StayWithoutSignal>
    )
  }

  // 'Mark' may be the book or just a word, so that one gets both. 'Jude' has one chapter to open.
  const named = findBook(q)
  const refs = named && named.chapters > 1 ? null : parseRefs(q)
  if (refs) redirect(refsHref(refs))
  const beyond = named ? null : findBook(q.replace(/[\d\s:.,;–-]+$/, ""))

  return (
    <StayWithoutSignal>
      <PublicShell tab="bible" wide back={<BackLink href="/bible">All the books</BackLink>}>
        <h1 className="sr-only">Find a verse</h1>
        <div className="space-y-7 lg:max-w-2xl">
          <Find key={q} q={q} longest={LONGEST} />
          {named && <BookFound book={named} />}
          {beyond ? <BookFound book={beyond} beyond /> : <SearchResults q={q} part={part} results={await searchBible(q, part)} />}
        </div>
      </PublicShell>
    </StayWithoutSignal>
  )
}
