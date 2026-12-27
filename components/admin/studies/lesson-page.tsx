"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useConfirm } from "@/components/admin/confirm-dialog"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { andList } from "@/components/admin/disciples/words"
import { LinkCard } from "@/components/admin/events/link-card"
import { BackLink, PageHeader } from "@/components/admin/shell"
import { ForLeading } from "@/components/admin/studies/for-leading"
import { LessonForm } from "@/components/admin/studies/lesson-form"
import { useThisWeek } from "@/components/admin/studies/use-this-week"
import { useOpened } from "@/components/admin/use-opened"
import { LessonHead, LessonParts } from "@/components/public/study/lesson-parts"
import { Button } from "@/components/ui/button"
import { CopyText } from "@/components/ui/copy-text"
import { LoadError, StaleNote } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { Tag } from "@/components/ui/tag"
import { messageOf } from "@/lib/api-client"
import type { StudiesResponse, Study } from "@/lib/api-types"
import { manilaDay, shortDay } from "@/lib/manila"
import type { LessonUse } from "@/lib/studies/library"
import type { Reading } from "@/lib/studies/reading"
import { placeInSeries } from "@/lib/studies/series"
import { lessonForGroup, lessonPath } from "@/lib/studies/texts"
import { toast } from "@/lib/toast"

const BACK = { href: "/admin/studies", label: "Lessons" }

interface LessonResponse {
  study: Study
  thisWeek: boolean
  reading: Reading
  usedBy: LessonUse
}

/** One of our lessons as people see it, and everything a leader can do with it. */
export function LessonPage({ id, origin, seriesNames }: { id: string; origin: string; seriesNames: string[] }) {
  const url = `/api/admin/studies/${id}`
  const { call } = useConsole()
  const form = useOpened("edit")
  const { data, error, failure, reload, setData } = useLeaderData<LessonResponse>(url)
  // For the series there are, and to know which lesson was this week's before this one.
  const library = useLeaderData<StudiesResponse>("/api/admin/studies")
  const [busy, setBusy] = useState(false)

  const { setData: setLibrary } = library
  const chooseForWeek = useThisWeek(
    useCallback(
      (thisWeekId) => {
        setLibrary((now) => now && { ...now, thisWeekId })
        setData((now) => now && { ...now, thisWeek: thisWeekId === id })
      },
      [id, setData, setLibrary],
    ),
  )

  if (!data) {
    if (failure?.status === 404) {
      return (
        <>
          <PageHeader title="This lesson is gone" back={BACK} />
          <p className="text-muted-foreground">It was deleted, or the link is wrong. The other lessons are still there.</p>
        </>
      )
    }
    return error ? (
      <>
        <PageHeader title="Lesson" back={BACK} />
        <LoadError message={error} onRetry={reload} />
      </>
    ) : (
      <PageLoading />
    )
  }

  const { study, thisWeek, reading, usedBy } = data
  const stale = error ?? library.error
  const link = origin + lessonPath(study.slug)

  async function setPublished(published: boolean) {
    setBusy(true)
    try {
      await call(url, { method: "PATCH", body: { published } })
      setData((now) => now && { ...now, study: { ...now.study, published }, thisWeek: published && now.thisWeek })
      toast.success(published ? "Everyone can see it now" : "Only leaders can see it now")
      void library.reload()
    } catch (failure) {
      toast.error(published ? "It's still a draft" : "It's still showing", { description: messageOf(failure) })
    }
    setBusy(false)
  }

  return (
    <>
      <BackLink {...BACK} />
      {stale && (
        <div className="mb-4">
          <StaleNote
            message={stale}
            onRetry={() => {
              void reload()
              void library.reload()
            }}
          />
        </div>
      )}
      <article className="space-y-9 print:space-y-5">
        <LessonHead slug={study.slug} lesson={study} above={(study.series || !study.published || thisWeek) && <WhereItBelongs study={study} thisWeek={thisWeek} />}>
          {!study.published ? (
            <p className="mb-3">Only leaders can see this. Read it through, then show it to everyone.</p>
          ) : thisWeek ? (
            <p className="mb-3">It&apos;s on top of the Study page, and Lifelines see it too.</p>
          ) : null}
          <div className="flex flex-wrap gap-2.5">
            {!study.published ? (
              <Button busy={busy} busyLabel="One moment" onClick={() => setPublished(true)}>
                Show it on the Study page
              </Button>
            ) : (
              !thisWeek && (
                <Button disabled={!library.data} onClick={() => chooseForWeek(study, library.data!.thisWeekId)}>
                  Make it this week&apos;s lesson
                </Button>
              )
            )}
            <Button variant="outline" onClick={() => form.open("1")}>
              Edit the lesson
            </Button>
            {study.published && (
              <Button variant="outline" asChild>
                <Link href={`${lessonPath(study.slug)}/lead`}>Lead it</Link>
              </Button>
            )}
          </div>
          {study.published && (
            <Link href={lessonPath(study.slug)} className="link mt-1.5 inline-flex min-h-11 items-center">
              See it the way people do, or print it
            </Link>
          )}
        </LessonHead>

        <LessonParts lesson={study} reading={reading} />

        <ForLeading notes={study.leaderNotes} />
      </article>

      <div className="mt-9 grid gap-9 lg:grid-cols-2 lg:gap-12 print:hidden">
        {study.published && (
          <section aria-labelledby="share" className="space-y-4">
            <h2 id="share" className="title-lg">
              Tell people
            </h2>
            <LinkCard
              name={study.title}
              link={link}
              opens="Opens this lesson. Anyone can read it."
              picture={`/og?study=${study.slug}&v=${Date.parse(study.updatedAt)}`}
              alt={`${study.title}, ${study.passage}`}
            />
            <CopyText title="For the group chat" text={lessonForGroup(study, link, thisWeek)} />
          </section>
        )}
        <HideOrDelete study={study} thisWeek={thisWeek} usedBy={usedBy} busy={busy} onHide={() => setPublished(false)} />
      </div>

      {form.value === "1" && (
        <LessonForm
          study={study}
          // Without the others, it can still be rewritten.
          studies={library.data?.studies ?? [study]}
          seriesNames={seriesNames}
          onClose={form.close}
          onSaved={() => {
            form.close()
            toast.success("Changes saved")
            void reload()
            void library.reload()
          }}
        />
      )}
    </>
  )
}

function WhereItBelongs({ study, thisWeek }: { study: Study; thisWeek: boolean }) {
  return (
    <>
      {!study.published && <Tag tone="expected">Draft</Tag>}
      {thisWeek && <Tag tone="new">This week</Tag>}
      {placeInSeries(study)}
    </>
  )
}

/** 'Friday Fellowship today', 'Youth Night on Jan 9'. */
const eventAndDay = ({ name, day }: LessonUse["events"][number]) => `${name} ${day === manilaDay() ? "today" : `on ${shortDay(day)}`}`

/** Who has it now, and what they get instead. Whoever takes it away may not know that somebody chose it. */
function InUse({ thisWeek, usedBy: { lifelines, events } }: { thisWeek: boolean; usedBy: LessonUse }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 text-foreground">
      {thisWeek && (
        <li>
          It&apos;s <strong className="font-extrabold">this week&apos;s lesson</strong>. There&apos;s none until you choose another.
        </li>
      )}
      {lifelines.length > 0 && (
        <li>
          <strong className="font-extrabold">{andList(lifelines)}</strong> chose it. They&apos;ll read this week&apos;s lesson instead.
        </li>
      )}
      {events.length > 0 && (
        <li>
          It&apos;s for <strong className="font-extrabold">{andList(events.map(eventAndDay))}</strong>. People there will only get the Bible passage.
        </li>
      )}
    </ul>
  )
}

/** At the very end, away from what's used every week. */
function HideOrDelete({
  study,
  thisWeek,
  usedBy,
  busy,
  onHide,
}: {
  study: Study
  thisWeek: boolean
  usedBy: LessonUse
  busy: boolean
  onHide: () => void
}) {
  const router = useRouter()
  const { call } = useConsole()
  const { confirm, confirmDialog } = useConfirm()
  const [deleting, setDeleting] = useState(false)
  const inUse = (thisWeek || usedBy.lifelines.length + usedBy.events.length > 0) && <InUse thisWeek={thisWeek} usedBy={usedBy} />

  async function hide() {
    const sure =
      !inUse ||
      (await confirm({
        title: `Hide "${study.title}"?`,
        body: (
          <div className="space-y-2.5">
            {inUse}
            <p>Links that people already have to it stop working, until you show it again.</p>
          </div>
        ),
        confirmLabel: "Hide it",
        cancelLabel: "Keep it",
      }))
    if (sure) onHide()
  }

  async function remove() {
    const sure = await confirm({
      title: `Delete "${study.title}"?`,
      body: (
        <div className="space-y-2.5">
          {inUse}
          <p>The lesson goes for good, and links to it stop working. Meetings and events that used it stay, with what was read.</p>
          {study.published && <p>To take it off the Study page for a while, hide it instead.</p>}
        </div>
      ),
      confirmLabel: "Delete lesson",
      cancelLabel: "Keep it",
    })
    if (!sure) return
    setDeleting(true)
    try {
      await call(`/api/admin/studies/${study.id}`, { method: "DELETE" })
      toast.success("Lesson deleted")
      router.replace("/admin/studies")
    } catch (failure) {
      toast.error("Couldn't delete it", { description: messageOf(failure) })
      setDeleting(false)
    }
  }

  return (
    <section aria-labelledby="remove" className="border-t-2 border-muted pt-5 lg:border-t-0 lg:pt-0">
      <h2 id="remove" className="title-md">
        {study.published ? "Not for now?" : "Don't need it?"}
      </h2>
      <p className="mt-0.5 text-[0.9375rem] text-muted-foreground">
        {study.published ? "Hiding it takes it off the Study page and keeps it here as a draft." : "A draft can stay here as long as you like."}
      </p>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2.5">
        {study.published && (
          <Button variant="outline" size="sm" busy={busy} busyLabel="One moment" disabled={deleting} onClick={hide}>
            Hide this lesson
          </Button>
        )}
        <Button variant="link" size="sm" className="px-0 text-destructive" busy={deleting} busyLabel="Deleting" disabled={busy} onClick={remove}>
          Delete this lesson
        </Button>
      </div>
      {confirmDialog}
    </section>
  )
}

function PageLoading() {
  return (
    <>
      <BackLink {...BACK} />
      <div role="status" className="space-y-5">
        <span className="sr-only">Loading the lesson</span>
        <Skeleton className="h-40 rounded-2xl" />
        <Skeleton className="h-9 w-3/5" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-12 w-4/5 rounded-full" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </>
  )
}
