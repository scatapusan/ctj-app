import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { BackLink } from "@/components/public/bible/back-link"
import { Chapter } from "@/components/public/bible/chapter"
import { Elsewhere } from "@/components/public/bible/elsewhere"
import { Jump } from "@/components/public/bible/jump"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { TextSize } from "@/components/public/bible/text-size"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { bookByCode } from "@/lib/bible/books"
import type { ChapterText } from "@/lib/bible/chapter"
import { chapterBeside, formatRef, refHref, type Ref } from "@/lib/bible/refs"

/** On paper there's only the chapter. */
const ON_PAPER = "@media print{header{display:none!important}}"

/** A chapter to read. The server makes it, or without signal the phone itself, from the whole Bible it keeps. */
export function ChapterPage({ here, text }: { here: Ref; text: ChapterText }) {
  const before = chapterBeside(here, -1)
  const after = chapterBeside(here, 1)
  const numbers = text.verses.map((verse) => verse.n)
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
      <div className="scrolls-when-short sticky top-0 z-20 -mx-4 mb-5 border-b-2 border-edge bg-background px-4 lg:mx-0 lg:px-0 print:static print:mx-0 print:px-0">
        <Jump here={here} />
      </div>
      {/* Every verse is a button. In Psalm 119 that's a long way to the next chapter for whoever can't tap. */}
      <a
        href="#chapters"
        className="sr-only focus:not-sr-only focus:mb-4 focus:inline-block focus:rounded-lg focus:bg-primary focus:text-primary-foreground focus:px-4 focus:py-3 focus:font-extrabold"
      >
        Skip the verses
      </a>
      <Chapter here={here} text={text} />
      {missing.length > 0 && (
        <p className="mt-6 text-sm text-muted-foreground">
          {missing.length === 1 ? `There's no verse ${missing[0]} here.` : `There are no verses ${missing.join(" and ")} here.`} The oldest copies of
          the Bible don&apos;t have {missing.length === 1 ? "it" : "them"}.
        </p>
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
            <Link href={refHref(after)} prefetch={false}>
              <OnTheWay>Next: {formatRef(after)}</OnTheWay>
            </Link>
          </Button>
        )}
        {before && (
          <Button size="lg" variant="outline" asChild>
            <Link href={refHref(before)} prefetch={false}>
              <OnTheWay>Previous: {formatRef(before)}</OnTheWay>
            </Link>
          </Button>
        )}
      </nav>
      <div className="mt-8">
        <Elsewhere refs={[here]} />
      </div>
    </PublicShell>
  )
}
