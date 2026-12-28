import Link from "next/link"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { ChapterNumbers } from "@/components/public/bible/books"
import { ChapterLink } from "@/components/public/bible/my-bible"
import { SearchLink } from "@/components/public/bible/search-for"
import { Button } from "@/components/ui/button"
import { bookByCode, type Book } from "@/lib/bible/books"
import type { Place } from "@/lib/bible/look-up"
import { formatRef, lookUpHref, refHref, wholeChapter } from "@/lib/bible/refs"
import type { Found, Results } from "@/lib/bible/search"
import { searchHref } from "@/lib/bible/typed"
import { inVersion, langOf, TAGALOG, versionById } from "@/lib/bible/versions"
import type { InOtherWords as InOtherWordsFound } from "@/lib/bible/word-for-word"
import { cn } from "@/lib/utils"

const number = (n: number) => n.toLocaleString("en-PH")

/** What a search found. */
export function SearchResults({ q: typed, part, results: { verses, total, byHeart, close, instead, offer, about, topic } }: { q: string; part?: Book["part"]; results: Results }) {
  const asked = about ?? typed
  const q = instead ?? asked
  const all = total.old + total.new
  if (all + byHeart.length + close.length === 0) return <NothingFound q={asked} offer={offer} />
  const parts = [
    { name: "All", part: undefined, count: all },
    { name: "New Testament", part: "new", count: total.new },
    { name: "Old Testament", part: "old", count: total.old },
  ] as const
  const shown = part ? total[part] : all
  const inTagalog = [...byHeart, ...verses, ...close].every(({ version }) => version === TAGALOG)
  return (
    <div className="space-y-8">
      {inTagalog && (
        <p className="-mb-4 text-[0.9375rem] text-muted-foreground">
          In Tagalog, from <span lang="fil">{versionById(TAGALOG).name}</span>.
        </p>
      )}
      {byHeart.length > 0 && (
        <section>
          <h2 className="title-lg break-words">{topic ? `About “${q}”` : byHeart.length === 1 ? "Is it this one?" : "Is it one of these?"}</h2>
          <VerseList found={byHeart} />
        </section>
      )}
      {all > 0 && (
        <section>
          <h2 className="title-lg break-words">
            {`${number(all)} ${all === 1 ? "verse" : "verses"} with “${q}”`}
          </h2>
          {instead && <p className="mt-1 break-words text-[0.9375rem] text-muted-foreground">{`Nothing has “${asked}”.`}</p>}
          {all > 50 && total.old > 0 && total.new > 0 && (
            <nav aria-label="Where to look" className="scrollbar-none -mx-4 mt-2 flex gap-2 overflow-x-auto px-4 py-1">
              {parts.map(({ name, part: one, count }) => (
                <SearchLink
                  key={name}
                  q={q}
                  part={one}
                  replace
                  aria-current={one === part ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 text-[0.9375rem] font-extrabold",
                    one === part ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground",
                  )}
                >
                  {name}
                  <span className={cn("tabular-nums", one === part ? "text-on-chosen" : "text-muted-foreground")}>{number(count)}</span>
                </SearchLink>
              ))}
            </nav>
          )}
          {shown > verses.length && <p className="mt-2 text-[0.9375rem] text-muted-foreground">Here are the first {verses.length}. Add a word to find fewer.</p>}
          <VerseList found={verses} />
        </section>
      )}
      {close.length > 0 && (
        <section>
          <h2 className="title-lg">{all === 0 ? "No verse has all of those words" : "These come close"}</h2>
          {offer && <DidYouMean q={offer} />}
          <p className="mt-1 text-[0.9375rem] text-muted-foreground">
            {all === 0 && "These come close. "}Do you know it from another Bible? Then the words are a little different here.
          </p>
          <VerseList found={close} />
        </section>
      )}
    </div>
  )
}

/** They open in the Bible that has these words, or else in the one this phone reads in. */
function VerseList({ found }: { found: Found[] }) {
  return (
    <ul className="mt-2 divide-y-2 divide-dashed divide-border">
      {found.map((one) => (
        <li key={formatRef(one.ref)}>
          <OneVerse found={one} />
        </li>
      ))}
    </ul>
  )
}

function OneVerse({ found: { ref: at, pieces, version } }: { found: Found }) {
  const Open = version ? Link : ChapterLink
  return (
    <Open href={version ? inVersion(refHref(at), version) : refHref(at)} prefetch={false} className="block py-3.5 active:bg-secondary">
      <span className="flex items-center gap-2 font-extrabold text-accent">
        <OnTheWay>{formatRef(at)}</OnTheWay>
      </span>
      <span lang={version && langOf(version)} className="mt-0.5 block text-[1.0625rem] leading-relaxed">
        {pieces.map(({ text, marked }, i) =>
          marked ? (
            <mark key={i} className="rounded-sm bg-primary text-primary-foreground">
              {text}
            </mark>
          ) : (
            text
          ),
        )}
      </span>
    </Open>
  )
}

const MOST_IN_ANOTHER = 10

/** Verses that have it word for word in another one of our Bibles. They open in that one. */
export function InOtherWords({ version, verses }: InOtherWordsFound) {
  return (
    <section>
      <h2 className="title-lg">{version === TAGALOG ? "In Tagalog" : `In the ${versionById(version).name}`}</h2>
      {verses.length > MOST_IN_ANOTHER && (
        <p className="mt-1 text-[0.9375rem] text-muted-foreground">
          Here are the first {MOST_IN_ANOTHER} of {number(verses.length)}. Add a word to find fewer.
        </p>
      )}
      <VerseList found={verses.slice(0, MOST_IN_ANOTHER)} />
    </section>
  )
}

/** The places they typed, when it's more than one, or one that isn't there. */
export function Places({ places }: { places: Place[] }) {
  return (
    <section>
      <h2 className="title-lg">{places.length > 1 ? "Which one first?" : "There's no such verse"}</h2>
      <ul className="mt-2 divide-y-2 divide-dashed divide-border">
        {places.map(({ ref, begins, last }) => {
          const chapter = wholeChapter(bookByCode(ref.book), ref.chapter)
          return (
            <li key={formatRef(ref)}>
              <ChapterLink href={lookUpHref([begins ? ref : chapter])} className="block py-3.5 active:bg-secondary">
                <span className="flex items-center gap-2 font-extrabold text-accent">
                  <OnTheWay>{formatRef(begins ? ref : chapter)}</OnTheWay>
                </span>
                <span className="mt-0.5 line-clamp-2 text-[1.0625rem] leading-relaxed">{begins ?? `It ends at verse ${last}. Open it here.`}</span>
              </ChapterLink>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Another word that's nearly the same. It may be a slip, and it may not: 'texting' isn't 'testing'. */
const DidYouMean = ({ q }: { q: string }) => (
  <p className="break-words">
    <SearchLink q={q} className="inline-flex min-h-11 max-w-full items-center">
      <span className="min-w-0">
        Did you mean <span className="link">“{q}”</span>?
      </span>
    </SearchLink>
  </p>
)

function NothingFound({ q, offer }: { q: string; offer?: string }) {
  return (
    <section className="rounded-2xl border-2 border-dashed border-border px-5 py-7">
      <h2 className="title-lg break-words">Nothing with “{q}”</h2>
      {offer && <DidYouMean q={offer} />}
      <p className="mt-2 text-muted-foreground">
        This finds the Bible&apos;s own words, in English and in Tagalog. Check the spelling, or try one or two you&apos;re sure of. If you know where it is,
        type that: John 15, or Juan 15.
      </p>
      <ul aria-label="Words to try" className="mt-4 flex flex-wrap gap-2">
        {["hope", "forgive", "afraid", "friend"].map((word) => (
          <li key={word}>
            <Link href={searchHref({ q: word })} prefetch={false} className="inline-flex min-h-11 items-center rounded-full border-2 border-edge bg-card px-4 font-extrabold hover:bg-secondary active:bg-secondary">
              {word}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** They typed a book's name, so here are its chapters. `beyond` is for a chapter it doesn't have. */
export function BookFound({ book, beyond }: { book: Book; beyond?: boolean }) {
  return (
    <section>
      <h2 className="title-lg">{beyond ? `${book.name} has ${book.chapters} ${book.chapters === 1 ? "chapter" : "chapters"}` : book.name}</h2>
      <p className="mb-3 mt-1 text-[0.9375rem] text-muted-foreground">Choose one to read.</p>
      <ChapterNumbers book={book} />
    </section>
  )
}

/** 'Corinthians' is two letters, and somebody new to the Bible doesn't know that. */
export function SameNamed({ books }: { books: Book[] }) {
  if (books.length === 0) return null
  return (
    <section>
      <h2 className="title-lg">Which one?</h2>
      <div className="mt-3 flex flex-wrap gap-2.5">
        {books.map(({ code, name }) => (
          <Button key={code} variant="outline" asChild>
            <Link href={searchHref({ q: name })} prefetch={false}>
              {name}
            </Link>
          </Button>
        ))}
      </div>
    </section>
  )
}
