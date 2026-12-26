"use client"

import { useLeaderData } from "@/components/admin/console"
import { EventReading } from "@/components/public/study/event-reading"
import { LessonRow } from "@/components/public/study/lesson-row"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import type { ConsoleEvent, StudiesResponse } from "@/lib/api-types"
import { lookUpHref, parseRefs } from "@/lib/bible/refs"
import { weAreIn } from "@/lib/event-texts"

/** What we're studying that day: the lesson, to get ready and to lead it, or else the passage. */
export function EventStudy({ event, today, onChoose }: { event: ConsoleEvent; today: string; onChoose?: () => void }) {
  const { studyId, passage, phase } = event
  const { data, error } = useLeaderData<StudiesResponse>(studyId ? "/api/admin/studies" : null)
  const lesson = data?.studies.find((one) => one.id === studyId)
  const refs = passage ? parseRefs(passage) : null

  if (!studyId && !refs) {
    if (!onChoose) return null
    return (
      <Empty
        title="What are we studying?"
        action={
          <Button variant="outline" size="sm" onClick={onChoose}>
            Choose a lesson
          </Button>
        }
      >
        Pick a lesson or a passage. People see it on the front page, and can open it as soon as they check in.
      </Empty>
    )
  }
  return (
    <section aria-labelledby="study">
      <h2 id="study" className="title-lg mb-3">
        {phase === "past" ? "What we studied" : "What we're studying"}
      </h2>
      {lesson ? (
        <div className="panel overflow-hidden">
          <LessonRow
            lesson={lesson}
            href={`/admin/studies/${lesson.id}`}
            tags={!lesson.published && <Tag tone="expected">Draft</Tag>}
          />
        </div>
      ) : studyId && !data && !error ? (
        <div role="status">
          <span className="sr-only">Loading the lesson</span>
          <Skeleton className="h-[76px] rounded-2xl" />
        </div>
      ) : (
        refs && (
          <EventReading
            study={{ slug: null, passage: passage!, href: lookUpHref(refs) }}
            when={phase === "past" ? "We were in" : weAreIn(event.day, today)}
          />
        )
      )}
    </section>
  )
}
