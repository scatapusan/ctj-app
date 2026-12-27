import type { Metadata } from "next"
import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { PublicShell } from "@/components/public/shell"
import { LessonRow } from "@/components/public/study/lesson-row"
import { PlanRow } from "@/components/public/study/plan-row"
import { SeriesCard } from "@/components/public/study/series-card"
import { ThisWeek } from "@/components/public/study/this-week"
import type { Study } from "@/lib/api-types"
import { toBrief } from "@/lib/studies/library"
import { getLessons } from "@/lib/studies/public"
import { inSeries } from "@/lib/studies/series"
import { SERIES_ABOUT } from "@/lib/studies/starters"

const description = "This week's lesson, short Bible studies to do alone or together, and reading plans."
export const metadata: Metadata = {
  title: "Study",
  description,
  openGraph: {
    type: "website",
    siteName: "CTJCC Marikina",
    locale: "en_PH",
    title: "Study the Bible with us",
    description,
    images: [{ url: "/og?study=", width: 1200, height: 630, alt: "Study the Bible with us" }],
  },
}
export const dynamic = "force-dynamic"

/** What to read: this week's lesson first, then everything else there is. */
export default async function StudyPage() {
  const library = await getLessons()
  const lessons = library?.lessons ?? []
  const thisWeek = library?.thisWeek

  return (
    <PublicShell tab="study" wide>
      <div className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-12 lg:pt-4">
        <div className="min-w-0 lg:sticky lg:top-8">{thisWeek ? <ThisWeek lesson={toBrief(thisWeek)} /> : <h1 className="title-xl">Study</h1>}</div>
        <div className="min-w-0 space-y-8">
          {library === null && (
            // Marked for public/sw.js, so that no phone keeps the page like this.
            <div data-not-loaded="" role="alert" className="rounded-2xl border-2 border-destructive bg-card px-5 py-4">
              <p className="font-bold">We couldn&apos;t load the lessons.</p>
              {/* This same address, asked for afresh. */}
              <a href="" className="link inline-flex min-h-11 items-center">
                Try again
              </a>
            </div>
          )}
          {lessons.length > 0 && <Series lessons={lessons} />}
          <section aria-labelledby="plans">
            <h2 id="plans" className="title-lg">
              Reading plans
            </h2>
            <p className="mb-3 mt-1 text-muted-foreground">A passage a day, at your own pace.</p>
            <PlanRow />
          </section>
          <BibleCard />
          {library && lessons.length === 0 && (
            <p className="rounded-2xl border-2 border-dashed border-border px-5 py-6 text-center text-muted-foreground">
              Lessons from our leaders will show up here.
            </p>
          )}
        </div>
      </div>
    </PublicShell>
  )
}

function Series({ lessons }: { lessons: Study[] }) {
  const groups = inSeries(lessons)
  return (
    <section aria-labelledby="series" className="space-y-3">
      <h2 id="series" className="title-lg">
        Lessons
      </h2>
      {groups.map(({ series, lessons }) => (
        <SeriesCard
          key={series}
          id={`study-${series}`}
          name={series ?? "More lessons"}
          about={series === null ? "Each one stands on its own." : SERIES_ABOUT[series]}
          seed={lessons[0].slug}
          count={lessons.length}
          open={groups.length === 1}
        >
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              <LessonRow lesson={toBrief(lesson)} number={lesson.position} href={`/study/${lesson.slug}`} />
            </li>
          ))}
        </SeriesCard>
      ))}
    </section>
  )
}

function BibleCard() {
  return (
    <Link href="/bible" className="panel flex items-stretch overflow-hidden hover:bg-secondary active:bg-secondary">
      <EventPrint seed="the-word" width={88} height={88} tile={17} pivot={0.9} className="w-[88px] shrink-0 border-r-2 border-foreground" />
      <span className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-4">
        <span className="min-w-0 flex-1">
          <span className="title-md block">The whole Bible</span>
          <span className="mt-0.5 block text-[0.9375rem] leading-snug text-muted-foreground">Any book, any chapter.</span>
        </span>
        <Chevron />
      </span>
    </Link>
  )
}
