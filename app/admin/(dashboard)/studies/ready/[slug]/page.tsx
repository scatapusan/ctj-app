import type { Metadata } from "next"
import { AddReady } from "@/components/admin/studies/add-ready"
import { ForLeading } from "@/components/admin/studies/for-leading"
import { BackLink, PageHeader } from "@/components/admin/shell"
import { LessonHead, LessonParts } from "@/components/public/study/lesson-parts"
import { StillLoading } from "@/components/public/still-loading"
import { readLesson } from "@/lib/studies/reading"
import { placeInSeries } from "@/lib/studies/series"
import { starterBriefs, starterBySlug } from "@/lib/studies/starters"

export const metadata: Metadata = { title: "Ready-made lesson" }

const BACK = { href: "/admin/studies", label: "Lessons" }

/** A ready-made lesson, all of it, for a leader to read before anyone else does. */
export default async function ReadyLessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const lesson = starterBySlug(slug)
  if (!lesson) {
    return (
      <>
        <PageHeader title="That lesson isn't here" back={BACK} />
        <p className="text-muted-foreground">The link is wrong, or the lesson isn&apos;t in the app anymore.</p>
      </>
    )
  }
  const series = starterBriefs().filter((one) => one.series === lesson.series)
  return (
    <>
      <BackLink {...BACK} />
      <article className="space-y-9 print:space-y-5">
        <LessonHead slug={slug} lesson={lesson} above={placeInSeries(lesson)}>
          <p className="rounded-xl border-2 border-dashed border-foreground px-3.5 py-3">
            This was drafted with AI. Please read all of it, with your Bible open, before you add it.
          </p>
        </LessonHead>
        <LessonParts lesson={lesson} reading={await readLesson(lesson)} />
        <ForLeading notes={lesson.leaderNotes} />
        <div className="print:hidden">
          <AddReady key={slug} lesson={series.find((one) => one.slug === slug)!} series={series} />
        </div>
      </article>
      <StillLoading />
    </>
  )
}
