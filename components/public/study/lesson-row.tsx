import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { Opening } from "@/components/public/study/opening"
import type { StudyBrief } from "@/lib/api-types"

/** A lesson in a list: its print, its place in the series, its name and what it reads. */
export function LessonRow({
  lesson,
  href,
  number,
  tags,
}: {
  lesson: Pick<StudyBrief, "slug" | "title" | "passage">
  href: string
  number?: number | null
  tags?: React.ReactNode
}) {
  return (
    <Link href={href} prefetch={false} className="flex min-h-[72px] items-center gap-3 px-3 py-2.5 -outline-offset-4 hover:bg-secondary active:bg-secondary">
      <span className="relative grid size-[52px] shrink-0 place-items-center overflow-hidden rounded-lg border-2 border-foreground">
        <EventPrint seed={lesson.slug} width={52} height={52} tile={12} className="absolute inset-0" />
        {number && (
          <span className="relative grid h-7 min-w-7 place-items-center rounded-md border-2 border-foreground bg-background px-1 text-[min(0.9375rem,20px)] font-black tabular-nums leading-none">
            {number}
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words text-[1.0625rem] font-extrabold leading-tight">{lesson.title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          {tags}
          <span className="line-clamp-1 text-sm tabular-nums text-muted-foreground">{lesson.passage}</span>
        </span>
      </span>
      <Opening>
        <Chevron />
      </Opening>
    </Link>
  )
}
