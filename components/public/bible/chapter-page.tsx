import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { BackLink } from "@/components/public/bible/back-link"
import { Chapter } from "@/components/public/bible/chapter"
import { Jump } from "@/components/public/bible/jump"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { TagalogRights } from "@/components/public/bible/tagalog-rights"
import { TextSize } from "@/components/public/bible/text-size"
import { WhichBible } from "@/components/public/bible/which-bible"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { bookByCode } from "@/lib/bible/books"
import { numbersOf, type ChapterText } from "@/lib/bible/chapter"
import { chapterBeside, formatRef, refHref, type Ref } from "@/lib/bible/refs"
import { FIRST, inVersion, isOurs, TAGALOG, versionById, type PublishedVersion, type VersionId } from "@/lib/bible/versions"

/** On paper there's only the chapter. */
const ON_PAPER = "@media print{header{display:none!important}}"

/**
 * A chapter to read, in one of the Bibles. The server makes it, or without
 * signal the phone itself, from the whole Bible it keeps. `rights` is what a
 * publisher wants under its words, and `lent` are the publishers' that open here.
 */
export function ChapterPage({
  here,
  text,
  version = FIRST,
  readsIn = version,
  lent = [],
  rights,
  note,
  notInTheOldest,
}: {
  here: Ref
  text: ChapterText
  version?: VersionId
  /** The one they asked for, when that one doesn't open right now. The next chapter may. */
  readsIn?: VersionId
  lent?: PublishedVersion[]
  rights?: React.ReactNode
  /** Why it isn't the one they asked for. */
  note?: string | false
  /** The verses that the oldest copies don't have. In our own Bibles that's why one is missing. */
  notInTheOldest?: number[]
}) {
  const bible = versionById(version)
  const before = chapterBeside(here, -1)
  const after = chapterBeside(here, 1)
  const numbers = text.verses.flatMap(numbersOf)
  const missing = Array.from({ length: numbers.at(-1)! }, (_, i) => i + 1).filter((n) => !numbers.includes(n))

  return (
    <PublicShell
      tab="bible"
      wide
      back={<BackLink href="/bible">Bible</BackLink>}
      action={<TextSize />}
      className="mx-auto w-full lg:max-w-2xl"
    >
      <style dangerouslySetInnerHTML={{ __html: ON_PAPER }} />
      <div data-top-bar="" className="scrolls-when-short sticky top-0 z-20 -mx-4 mb-5 border-b-2 border-edge bg-background px-4 lg:mx-0 lg:px-0 print:static print:mx-0 print:px-0">
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <Jump here={here} version={readsIn} />
          <WhichBible here={here} version={version} lent={lent} className="mb-1.5 mt-1.5" />
        </div>
      </div>
      {note && <p className="mb-5 rounded-xl border-2 border-dashed border-edge bg-secondary px-4 py-3 font-bold leading-snug">{note}</p>}
      {/* Every verse is a button. In Psalm 119 that's a long way to the next chapter for whoever can't tap. */}
      <a
        href="#chapters"
        className="sr-only focus:not-sr-only focus:mb-4 focus:inline-block focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-3 focus:font-extrabold"
      >
        Skip the verses
      </a>
      <Chapter here={here} text={text} version={version} />
      {missing.length > 0 && (
        <p className="mt-6 text-sm text-muted-foreground">
          {missing.length === 1 ? `There's no verse ${missing[0]} here.` : `There are no verses ${missing.join(" and ")} here.`}
          {(notInTheOldest ?? missing).length > 0 && missing.every((n) => (notInTheOldest ?? missing).includes(n)) && ` The oldest copies of the Bible don't have ${missing.length === 1 ? "it" : "them"}.`}
        </p>
      )}
      {/* The Tagalog one has them all, and says which. */}
      {version === TAGALOG && text.verses.some((verse) => /[[\]]/.test(verse.text)) && (
        <p className="mt-6 text-sm text-muted-foreground">The words in [brackets] aren&apos;t in every old copy of the Bible.</p>
      )}
      <EventPrint
        seed={bookByCode(here.book).slug}
        width={360}
        height={40}
        tile={16}
        pivot={1.6}
        pivotAt={[0.5, 0.5]}
        className="mt-9 h-10 rounded-lg border-2 border-edge print:hidden"
      />
      <nav id="chapters" tabIndex={-1} aria-label="Chapters" className="mt-5 grid gap-3 outline-none print:hidden">
        {after && (
          <Button size="lg" asChild>
            <Link href={inVersion(refHref(after), readsIn)} prefetch={false}>
              <OnTheWay>Next: {formatRef(after)}</OnTheWay>
            </Link>
          </Button>
        )}
        {before && (
          <Button size="lg" variant="outline" asChild>
            <Link href={inVersion(refHref(before), readsIn)} prefetch={false}>
              <OnTheWay>Previous: {formatRef(before)}</OnTheWay>
            </Link>
          </Button>
        )}
      </nav>
      <div className="mt-8 text-sm text-muted-foreground">
        <p>
          {bible.name} ({bible.short}). {rights ?? (isOurs(version) && "Free for everyone.")}
        </p>
        {version === TAGALOG && <TagalogRights />}
        <WhichBible here={here} version={version} lent={lent} className="mt-3 text-foreground">
          Read it in another Bible
        </WhichBible>
      </div>
    </PublicShell>
  )
}
