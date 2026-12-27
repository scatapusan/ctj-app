import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { KeepForLater } from "@/components/public/offline/keep-for-later"
import { Opening } from "@/components/public/study/opening"
import { PassageName } from "@/components/public/study/passage-name"
import { PassagePlate } from "@/components/public/study/passage-plate"
import { Button } from "@/components/ui/button"
import type { StudyBrief } from "@/lib/api-types"

/** This week's lesson, the way the front page shows the next event. */
export function ThisWeek({ lesson: { slug, title, passage, bigIdea } }: { lesson: StudyBrief }) {
  return (
    <article className="panel overflow-hidden">
      <KeepForLater path={`/study/${slug}`} />
      <div className="relative border-b-2 border-foreground">
        <EventPrint seed={slug} width={360} height={196} pivotAt={[0.84, 0.16]} className="h-[clamp(9rem,42vw,13rem)]" />
        <PassagePlate passage={passage} className="absolute bottom-4 left-4" />
      </div>
      <div className="px-4 pb-6 pt-4">
        <p className="text-[0.9375rem] font-bold text-accent">This week&apos;s lesson</p>
        <h1 className="title-xl mt-1 break-words">{title}</h1>
        <p className="mt-2 text-[1.0625rem] font-semibold text-muted-foreground">
          <PassageName passage={passage} />
        </p>
        {bigIdea && <p className="mt-3 break-words text-[1.0625rem] leading-snug">{bigIdea}</p>}
        <Button size="xl" className="mt-5 w-full" asChild>
          <Link href={`/study/${slug}`}>
            <Opening />
            Open the lesson
          </Link>
        </Button>
      </div>
    </article>
  )
}
