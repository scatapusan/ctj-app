import type { Metadata } from "next"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { BackLink } from "@/components/public/bible/back-link"
import { Bookshelf } from "@/components/public/bible/bookshelf"
import { CarryOn } from "@/components/public/bible/carry-on"
import { Find } from "@/components/public/bible/find"
import { InTheNamedOne, MyBible, ThisBible } from "@/components/public/bible/my-bible"
import { OpensElsewhere } from "@/components/public/bible/opens-elsewhere"
import { BookFound, InOtherWords, Places, SameNamed, SearchResults } from "@/components/public/bible/results"
import { OutOfTheAddress } from "@/components/public/bible/search-for"
import { IsItYou, WhatHurts } from "@/components/public/bible/what-hurts"
import { WholeBibleCard } from "@/components/public/offline/whole-bible-card"
import { PublicShell } from "@/components/public/shell"
import { findBook, nearestBook, sameNamed, type Book } from "@/lib/bible/books"
import { findWords } from "@/lib/bible/find-words"
import { isPersonal } from "@/lib/bible/hurts"
import { lookUp } from "@/lib/bible/look-up"
import { lentHere } from "@/lib/bible/publishers"
import { isOnePage, lookUpHref } from "@/lib/bible/refs"
import { isSomeone } from "@/lib/bible/search"
import { LONGEST, TYPED_COOKIE, wordsFor } from "@/lib/bible/typed"
import { versionNamedIn } from "@/lib/bible/version-named"
import { FIRST, inVersion, isOurs, VERSIONS, type PublishedVersion, type VersionId } from "@/lib/bible/versions"
import { planBriefs } from "@/lib/studies/plans"

interface Props {
  /** `bible` is the one they read in, for when they type a place: John 3:16. */
  searchParams: Promise<{ q?: string | string[]; own?: string | string[]; in?: string | string[]; bible?: string | string[] }>
}

async function asked({ searchParams }: Props) {
  const { q, own, in: part, bible } = await searchParams
  const typed = own ? wordsFor(String(own), (await cookies()).get(TYPED_COOKIE)?.value) : String(q ?? "")
  return {
    q: typed.slice(0, LONGEST).trim(),
    isOwn: Boolean(own),
    part: part === "new" || part === "old" ? part : undefined,
    bible: VERSIONS.find(({ id }) => id === bible)?.id ?? FIRST,
  } as const
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { q, isOwn } = await asked(props)
  // The title is in the phone's history as well.
  return { title: q && !isOwn && !isPersonal(q) ? `“${q}” in the Bible` : "Bible", description: "Read the Bible, or find a verse by a word you remember." }
}

export default async function BiblePage(props: Props) {
  const { q, isOwn, part, bible } = await asked(props)
  if (!q) {
    return (
      <PublicShell tab="bible" wide>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h1 className="title-xl">Bible</h1>
          <MyBible lent={await lentHere()} />
        </div>
        <div className="space-y-5 lg:max-w-2xl">
          <Find q="" longest={LONGEST} />
          <CarryOn plans={planBriefs.map(({ slug, title, days }) => ({ slug, title, days }))} />
          <WholeBibleCard />
        </div>
        <div className="mt-9">
          <Bookshelf />
        </div>
      </PublicShell>
    )
  }

  // 'John 3:16 niv': what to look for, and in which one.
  const { id: wanted, rest } = versionNamedIn(q)
  const opensHere = wanted !== null && (isOurs(wanted) || (await lentHere()).some((id) => id === wanted))
  const readsIn = opensHere ? wanted : bible
  // 'Mark' may be the book or just a word, so that one gets both. 'Jude' has one chapter to open. 'Judas' is Jude in Tagalog, and more often somebody else.
  const named = findBook(rest)
  const places = !rest || (named && (named.chapters > 1 || named.name.toLowerCase() !== rest.toLowerCase())) ? null : await lookUp(rest)
  const refs = places?.map(({ ref }) => ref)
  const onOnePage = refs && isOnePage(refs) && places!.every(({ begins }) => begins)
  if (onOnePage && (!wanted || opensHere)) redirect(inVersion(lookUpHref(refs), readsIn))

  return (
    <PublicShell tab="bible" wide back={<BackLink href="/bible">All the books</BackLink>}>
      <h1 className="sr-only">Find a verse</h1>
      <div className="space-y-7 lg:max-w-2xl">
        {/* What's found below it has the words for a key, too. With two the same, both would stay on the page after the next search. */}
        <Find key={`find ${q}`} q={q} longest={LONGEST} />
        {!rest ? (
          <ThisBible key={`bible ${wanted}`} id={wanted!} opensHere={opensHere} />
        ) : onOnePage ? (
          <OpensElsewhere refs={refs} id={wanted as PublishedVersion} instead={bible} />
        ) : (
          <InTheNamedOne key={`found ${q}`} id={opensHere ? wanted : null}>
            <div className="space-y-7">{places ? <Places places={places} /> : await WhatItFinds({ q: rest, inAddress: isOwn ? null : q, part, named, readsIn })}</div>
          </InTheNamedOne>
        )}
      </div>
    </PublicShell>
  )
}

/** Not a place in the Bible, so it's a book, or words to look for. */
async function WhatItFinds({ q, inAddress, part, named, readsIn }: { q: string; inAddress: string | null; part: Book["part"] | undefined; named: Book | null; readsIn: VersionId }) {
  // Somebody types what hurts into the first box they see. A search would say "check the spelling", or show the worst story with that word in it.
  const { results, inOthers, othersFirst, help } = await findWords(q, { part, isABook: named !== null, readsIn })
  const leavesNoTrace = inAddress !== null && (help !== null || isPersonal(inAddress)) && <OutOfTheAddress q={inAddress} part={part} />
  if (help === "first") {
    return (
      <>
        {leavesNoTrace}
        <WhatHurts q={q} part={part} results={results} inOthers={inOthers} />
      </>
    )
  }
  // They want a chapter that the book doesn't have.
  const beyond = named || inOthers.length > 0 || isSomeone(q) ? null : nearestBook(q.replace(/[\d\s:.,;–-]+$/, ""))
  if (beyond && /\d/.test(q)) return <BookFound book={beyond} beyond />
  // 'Easter' is nowhere in it, but it has verses of its own. So it isn't a slip in Esther.
  const nothing = results.total.old + results.total.new === 0 && (named ? !results.topic : results.byHeart.length === 0)
  // A slip in a book's name, and there's no verse with what they typed in it.
  const book = named ?? (nothing || (results.instead && !results.topic) ? beyond : null)
  // New ones, not the old ones with other words in them: on a page that Chrome translates, those wouldn't change.
  const others = inOthers.map((other) => <InOtherWords key={`${q} ${other.version}`} {...other} />)
  return (
    <>
      {leavesNoTrace}
      {help === "beside" && <IsItYou q={q} />}
      {book ? <BookFound book={book} /> : <SameNamed books={sameNamed(q)} />}
      {othersFirst && others}
      {!(nothing && (book || inOthers.length > 0)) && <SearchResults key={`${q} ${part}`} q={q} part={part} results={results} />}
      {!othersFirst && others}
    </>
  )
}
