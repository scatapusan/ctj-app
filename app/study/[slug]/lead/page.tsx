import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Elsewhere } from "@/components/public/bible/elsewhere"
import { InEither } from "@/components/public/bible/in-either"
import { LeadIt } from "@/components/public/study/lead-it"
import { LeaderNotes, LessonPassage } from "@/components/public/study/lesson-parts"
import { LessonNotLoaded } from "@/components/public/study/not-loaded"
import { lentHere } from "@/lib/bible/publishers"
import { findLesson } from "@/lib/studies/public"
import { readLesson } from "@/lib/studies/reading"

export const dynamic = "force-dynamic"

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await findLesson((await params).slug)
  return { title: found ? `Leading ${found.lesson.title}` : "Study", description: found?.lesson.passage, robots: { index: false } }
}

/** A lesson, one step at a time, for whoever is leading it. */
export default async function LeadPage({ params }: Props) {
  const found = await findLesson((await params).slug)
  if (found === undefined) return <LessonNotLoaded />
  if (found === null) notFound()

  const { lesson } = found
  const reading = await readLesson(lesson)
  const other = { refs: reading.passages.map(({ ref }) => ref), lent: await lentHere() }
  return (
    <LeadIt
      lesson={lesson}
      verse={reading.memoryVerse}
      scripture={<LessonPassage reading={reading} />}
      scriptureBig={<LessonPassage reading={reading} textClass="text-[1.375rem] leading-[1.6] lg:text-[1.75rem]" />}
      elsewhere={<InEither follows english={<Elsewhere {...other} />} tagalog={reading.inTagalog && <Elsewhere {...other} inTagalog />} />}
      notes={lesson.leaderNotes && <LeaderNotes notes={lesson.leaderNotes} />}
    />
  )
}
