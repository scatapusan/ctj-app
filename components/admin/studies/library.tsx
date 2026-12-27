"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useLeaderData } from "@/components/admin/console"
import { useFocusAfter } from "@/components/admin/disciples/use-focus-after"
import { PrintStrip } from "@/components/admin/events/event-card"
import { PageHeader } from "@/components/admin/shell"
import { ChooseLesson } from "@/components/admin/studies/choose-lesson"
import { LessonForm } from "@/components/admin/studies/lesson-form"
import { useThisWeek } from "@/components/admin/studies/use-this-week"
import { useOpened } from "@/components/admin/use-opened"
import { LessonRow } from "@/components/public/study/lesson-row"
import { PassagePlate } from "@/components/public/study/passage-plate"
import { SeriesCard } from "@/components/public/study/series-card"
import { Button } from "@/components/ui/button"
import { Empty } from "@/components/ui/empty"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import type { StudiesResponse, StudyRow } from "@/lib/api-types"
import { inSeries, nextInSeries } from "@/lib/studies/series"
import type { StarterBrief } from "@/lib/studies/starters"

/** What each ready-made series is for, by its name. */
type SeriesAbout = Record<string, string>

/** Our own lessons, this week's, and the ready-made ones still to be read. */
export function LessonLibrary({ starters, about }: { starters: StarterBrief[]; about: SeriesAbout }) {
  const router = useRouter()
  const form = useOpened("new")
  const { data, error, reload, setData } = useLeaderData<StudiesResponse>("/api/admin/studies")
  const show = useCallback((thisWeekId: string | null) => setData((now) => now && { ...now, thisWeekId }), [setData])

  const added = new Set(data?.studies.map((study) => study.starter))
  const ready = starters.filter((starter) => !added.has(starter.slug))
  const canWrite = data?.enabled === true

  return (
    <>
      <PageHeader title="Lessons">
        {canWrite && (
          <Button variant="outline" onClick={() => form.open("1")}>
            Write a lesson
          </Button>
        )}
      </PageHeader>

      <div className="grid gap-9 lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="space-y-9">
          {!data && error && <LoadError message={error} onRetry={reload} />}
          {!data && !error && <LibraryLoading />}
          {data && error && <StaleNote message={error} onRetry={reload} />}
          {data && !data.enabled && (
            <Empty title="Our own library isn't switched on yet">
              An admin has to run the discipleship and Bible study update first. Until then, you can read the ready-made lessons here.
            </Empty>
          )}
          {data?.enabled && data.studies.length > 0 && (
            <>
              <ThisWeek data={data} show={show} />
              <OurLessons studies={data.studies} thisWeekId={data.thisWeekId} about={about} />
            </>
          )}
          {data?.enabled && data.studies.length === 0 && (
            <Empty title="No lessons of our own yet">Read a ready-made one through and add it, or write one yourself. Then people will see it on the Study page.</Empty>
          )}
        </div>

        {ready.length > 0 && (
          <section aria-labelledby="ready">
            <h2 id="ready" className="title-lg">
              Ready-made lessons
            </h2>
            <p className="mt-1 text-muted-foreground">These were drafted with AI. A pastor or a leader should read each one through before it goes up.</p>
            <Link href="/admin/studies/ready/all" prefetch={false} className="link mb-1 inline-flex min-h-11 items-center">
              All of them on paper, for your pastor
            </Link>
            <div className="space-y-3">
              {inSeries(ready).map(({ series, lessons }) => (
                <SeriesCard key={series} id={`ready-${series}`} name={series!} about={about[series!]} seed={lessons[0].slug} count={lessons.length} open={false}>
                  {lessons.map((lesson) => (
                    <li key={lesson.slug}>
                      <LessonRow lesson={lesson} number={lesson.position} href={`/admin/studies/ready/${lesson.slug}`} />
                    </li>
                  ))}
                </SeriesCard>
              ))}
            </div>
          </section>
        )}
      </div>

      {form.value === "1" && canWrite && (
        <LessonForm
          studies={data.studies}
          seriesNames={Object.keys(about)}
          onClose={form.close}
          onSaved={(id) => router.replace(`/admin/studies/${id}`)}
        />
      )}
    </>
  )
}

/** One job, once a week: usually the next one in the series, a tap away. */
function ThisWeek({ data: { studies, thisWeekId }, show }: { data: StudiesResponse; show: (id: string | null) => void }) {
  const [choosing, setChoosing] = useState(false)
  /** Chosen a moment ago. The one after it isn't offered yet: the button would look as if nothing had happened, and a second tap would skip a lesson. */
  const [chosen, setChosen] = useState<string | null>(null)
  const choose = useThisWeek(show)
  const focusAfter = useFocusAfter(thisWeekId)
  const shown = studies.filter((study) => study.published)
  const now = shown.find((study) => study.id === thisWeekId)
  const next = now && now.id !== chosen && nextInSeries(shown, now)

  function use(lesson: StudyRow) {
    setChosen(lesson.id)
    void choose(lesson, thisWeekId)
  }

  return (
    <section aria-labelledby="this-week">
      <h2 id="this-week" tabIndex={-1} className="title-lg mb-3 outline-none">
        This week&apos;s lesson
      </h2>
      {now ? (
        <div className="panel overflow-hidden">
          <Link href={`/admin/studies/${now.id}`} className="flex border-b-2 border-foreground -outline-offset-4 hover:bg-secondary">
            <PrintStrip seed={now.slug}>
              <PassagePlate passage={now.passage} size="sm" className="max-w-[86px]" />
            </PrintStrip>
            <span className="min-w-0 flex-1 self-center px-3.5 py-3">
              <span className="title-md line-clamp-3 break-words">{now.title}</span>
              <span className="mt-0.5 block text-[0.9375rem] text-muted-foreground">{now.passage}</span>
            </span>
          </Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-3.5 py-3">
            {next && (
              <>
                <p className="min-w-0 flex-1 basis-40 leading-snug">
                  <span className="block text-sm font-bold text-muted-foreground">Next in {next.series}</span>
                  <span className="break-words font-extrabold">{next.title}</span>
                </p>
                <Button
                  size="sm"
                  onClick={() => {
                    focusAfter("this-week")
                    use(next)
                  }}
                >
                  Use this one now
                </Button>
              </>
            )}
            {now.id === chosen && <p className="basis-full leading-snug">It&apos;s on top of the Study page now, and Lifelines see it too.</p>}
            <Button variant="outline" size="sm" onClick={() => setChoosing(true)}>
              Choose another
            </Button>
          </div>
        </div>
      ) : (
        <Empty
          title="Nothing chosen yet"
          action={
            shown.length > 0 && (
              <Button size="sm" onClick={() => setChoosing(true)}>
                Choose one
              </Button>
            )
          }
        >
          {shown.length > 0 ? "It goes on top of the Study page, and Lifelines see it too." : "Show a lesson on the Study page first. Then you can choose it here."}
        </Empty>
      )}
      <ChooseLesson
        open={choosing}
        lessons={shown}
        chosenId={thisWeekId}
        onClose={() => setChoosing(false)}
        onChoose={(lesson) => {
          setChoosing(false)
          if (lesson.id !== thisWeekId) use(lesson)
        }}
      />
    </section>
  )
}

function OurLessons({ studies, thisWeekId, about }: { studies: StudyRow[]; thisWeekId: string | null; about: SeriesAbout }) {
  const groups = inSeries(studies)
  return (
    <section aria-labelledby="ours">
      <h2 id="ours" className="title-lg mb-3">
        Our lessons
      </h2>
      <div className="space-y-3">
        {groups.map(({ series, lessons }) => {
          const drafts = lessons.filter((lesson) => !lesson.published).length
          return (
            <SeriesCard
              key={series}
              id={`ours-${series}`}
              name={series ?? "On their own"}
              tag={drafts > 0 && <Tag tone="expected">{drafts === 1 ? "1 draft" : `${drafts} drafts`}</Tag>}
              about={series === null ? undefined : about[series]}
              seed={lessons[0].slug}
              count={lessons.length}
              open={groups.length === 1}
            >
              {lessons.map((lesson) => (
                <li key={lesson.id}>
                  <LessonRow
                    lesson={lesson}
                    number={lesson.position}
                    href={`/admin/studies/${lesson.id}`}
                    tags={!lesson.published ? <Tag tone="expected">Draft</Tag> : lesson.id === thisWeekId && <Tag tone="new">This week</Tag>}
                  />
                </li>
              ))}
            </SeriesCard>
          )
        })}
      </div>
    </section>
  )
}

function LibraryLoading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading our lessons</span>
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-40 rounded-2xl" />
      <Skeleton className="mt-9 h-7 w-1/3" />
      <Skeleton className="h-28 rounded-2xl" />
      <Skeleton className="h-28 rounded-2xl" />
    </div>
  )
}
