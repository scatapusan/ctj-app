import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { EventPrint } from "@/components/brand/event-print"
import { BackLink } from "@/components/public/bible/back-link"
import { Chapter } from "@/components/public/bible/chapter"
import { Elsewhere } from "@/components/public/bible/elsewhere"
import { Jump } from "@/components/public/bible/jump"
import { OnTheWay } from "@/components/public/bible/on-the-way"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { TextSize } from "@/components/public/bible/text-size"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { bookByCode, bookBySlug } from "@/lib/bible/books"
import { chapterBeside, formatRef, refHref, wholeChapter } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { linkPreview } from "@/lib/link-preview"

interface Props {
  params: Promise<{ book: string; chapter: string }>
}

// The words never change, so each chapter is made the first time someone opens it, and kept.
export const revalidate = false
export const generateStaticParams = () => []

async function find(params: Props["params"]) {
  const { book: slug, chapter } = await params
  const book = bookBySlug(slug)
  if (!book || !/^[1-9]\d{0,2}$/.test(chapter)) return null
  const text = await readChapter(book, Number(chapter))
  return text && { here: wholeChapter(book, text.number), text }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await find(params)
  if (!found) return {}
  const words = found.text.verses.slice(0, 3).map((verse) => verse.text).join(" ")
  return linkPreview(formatRef(found.here), words.length > 160 ? `${words.slice(0, words.lastIndexOf(" ", 160))}…` : words)
}

/** On paper there's only the chapter, as wide as the paper allows. The posters set their own margins, to none. */
const ON_PAPER = "@media print{@page{margin:18mm}header{display:none!important}.max-w-md{max-width:none!important;padding:0!important}}"

export default async function ChapterPage({ params }: Props) {
  const found = await find(params)
  if (!found) notFound()
  const { here, text } = found
  const before = chapterBeside(here, -1)
  const after = chapterBeside(here, 1)
  const numbers = text.verses.map((verse) => verse.n)
  const missing = Array.from({ length: numbers.at(-1)! }, (_, i) => i + 1).filter((n) => !numbers.includes(n))

  return (
    <StayWithoutSignal>
      <PublicShell
        tab="bible"
        wide
        back={<BackLink href="/bible">Bible</BackLink>}
        action={<TextSize />}
        className="mx-auto w-full lg:max-w-2xl"
      >
        <style dangerouslySetInnerHTML={{ __html: ON_PAPER }} />
        <div className="scrolls-when-short sticky top-0 z-20 -mx-4 mb-5 border-b-2 border-foreground bg-background px-4 lg:mx-0 lg:px-0 print:static print:mx-0 print:px-0">
          <Jump here={here} />
        </div>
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
          className="mt-9 h-10 rounded-lg border-2 border-foreground print:hidden"
        />
        <nav aria-label="Chapters" className="mt-5 grid gap-3 print:hidden">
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
    </StayWithoutSignal>
  )
}
