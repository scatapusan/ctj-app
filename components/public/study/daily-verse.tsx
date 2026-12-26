import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { treadColors } from "@/components/brand/tread"
import { VersePicture } from "@/components/public/study/verse-picture"
import { asQuote } from "@/lib/bible/quote"
import { formatRef, parseRef, refHref } from "@/lib/bible/refs"
import { readPassage } from "@/lib/bible/text"
import { verseOfTheDay } from "@/lib/studies/daily-verse"
import { cn } from "@/lib/utils"

export interface VerseForToday {
  reference: string
  href: string
  words: string
}

/** The same verse for everybody, all day long. */
export async function verseFor(day: string): Promise<VerseForToday> {
  const ref = parseRef(verseOfTheDay(day))!
  return { reference: formatRef(ref), href: refHref(ref), words: asQuote((await readPassage(ref))!) }
}

const INK = "#1F2B4D"

/** The verse's own print, like an event's: the first of its prints that's on ink. */
function inkPrint(reference: string): string {
  let n = 0
  while (treadColors(`${reference} ${n}`).background !== INK) n++
  return `${reference} ${n}`
}

export function DailyVerse({ verse: { reference, href, words } }: { verse: VerseForToday }) {
  return (
    <section className="on-ink overflow-hidden rounded-2xl bg-foreground text-background">
      <div className="px-5 pb-5 pt-4">
        <h2 className="text-[15px] font-bold text-on-ink">Verse for today</h2>
        <blockquote
          className={cn(
            "mt-2.5 font-black tracking-[-0.02em] text-primary",
            words.length < 90 ? "text-[2rem] leading-[1.06]" : words.length < 180 ? "text-[1.625rem] leading-[1.12]" : "text-[1.375rem] leading-[1.2]",
          )}
        >
          {words}
        </blockquote>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href={href} prefetch={false} className="inline-flex min-h-11 items-center text-lg font-extrabold underline underline-offset-4">
            {reference}
          </Link>
          <VersePicture verse={reference} variant="ink" size="sm" />
        </div>
      </div>
      <EventPrint seed={inkPrint(reference)} width={360} height={64} tile={20} pivot={1.5} pivotAt={[0.86, 1.1]} className="h-16" />
    </section>
  )
}
