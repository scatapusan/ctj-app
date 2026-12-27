import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { LessonActions } from "@/components/public/study/lesson-actions"
import { LeaderNotes, LessonHead, LessonParts } from "@/components/public/study/lesson-parts"
import { LessonRow } from "@/components/public/study/lesson-row"
import { LessonNotLoaded } from "@/components/public/study/not-loaded"
import { SomethingSerious } from "@/components/public/study/something-serious"
import { PublicShell } from "@/components/public/shell"
import { Button } from "@/components/ui/button"
import { Disclosure } from "@/components/ui/disclosure"
import { Tag } from "@/components/ui/tag"
import type { Study } from "@/lib/api-types"
import { lentHere } from "@/lib/bible/publishers"
import { findLesson } from "@/lib/studies/public"
import { readLesson } from "@/lib/studies/reading"
import { placeInSeries } from "@/lib/studies/series"
import { lessonPath } from "@/lib/studies/texts"

export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await findLesson((await params).slug)
  if (!found) return { title: "Study" }
  const { slug, title, passage, bigIdea } = found.lesson
  const description = [passage, bigIdea].filter(Boolean).join(". ")
  return {
    title,
    description,
    openGraph: {
      type: "article",
      siteName: "CTJCC Marikina",
      locale: "en_PH",
      title,
      description,
      images: [{ url: `/og?study=${slug}`, width: 1200, height: 630, alt: `${title}, ${passage}` }],
    },
  }
}

/** One lesson, for one person on a bus and for eight people around a table. */
export default async function LessonPage({ params }: Props) {
  const found = await findLesson((await params).slug)
  if (found === undefined) return <LessonNotLoaded />
  if (found === null) notFound()

  const { lesson, thisWeek, next } = found
  const [reading, origin] = await Promise.all([readLesson(lesson), publicOrigin()])
  return (
    <PublicShell tab="study" wide action={null} className="print:pb-0">
      <article className="space-y-9 lg:pt-4 print:space-y-5 print:pt-0">
        <LessonHead slug={lesson.slug} lesson={lesson} above={(lesson.series || thisWeek) && <WhereItBelongs lesson={lesson} thisWeek={thisWeek} />}>
          <LessonActions lesson={lesson} />
        </LessonHead>
        <LessonParts lesson={lesson} reading={reading} lent={await lentHere()} />
        <Disclosure title="For whoever is leading" className="border-t-2 border-edge pt-2 print:hidden">
          <div className="space-y-4 pb-2">
            {lesson.leaderNotes && <LeaderNotes notes={lesson.leaderNotes} />}
            <p>Lead it shows one thing at a time, big enough to read out, and keeps the screen on. These notes come along.</p>
            <Button asChild>
              <Link href={`/study/${lesson.slug}/lead`}>Lead it</Link>
            </Button>
            <SomethingSerious />
          </div>
        </Disclosure>
        <p className="hidden border-t-2 border-edge pt-3 text-sm font-bold print:block">
          This lesson on your phone: {origin}
          {lessonPath(lesson.slug)}
        </p>
      </article>
      <nav aria-label="More lessons" className="mt-8 print:hidden">
        {next && (
          <>
            <h2 className="title-lg mb-3">Next in {lesson.series}</h2>
            <div className="panel overflow-hidden">
              <LessonRow lesson={next} number={next.position} href={`/study/${next.slug}`} />
            </div>
          </>
        )}
        <Link href="/study" className="link mt-3 inline-flex min-h-11 items-center">
          See all the lessons
        </Link>
      </nav>
    </PublicShell>
  )
}

function WhereItBelongs({ lesson, thisWeek }: { lesson: Study; thisWeek: boolean }) {
  return (
    <>
      {thisWeek && (
        <Tag tone="new" className="print:hidden">
          This week
        </Tag>
      )}
      {placeInSeries(lesson)}
    </>
  )
}
