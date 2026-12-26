"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useConsole, useLeaderData } from "@/components/admin/console"
import { LessonRow } from "@/components/public/study/lesson-row"
import { Button } from "@/components/ui/button"
import { LoadError } from "@/components/ui/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { messageOf } from "@/lib/api-client"
import type { StudiesResponse } from "@/lib/api-types"
import type { StarterBrief } from "@/lib/studies/starters"
import { toast } from "@/lib/toast"

/**
 * At the end of a ready-made lesson, so it's reached by reading it. One at a
 * time: there is no button for a whole series on purpose.
 */
export function AddReady({ lesson, series }: { lesson: StarterBrief; series: StarterBrief[] }) {
  const router = useRouter()
  const { call } = useConsole()
  const { data, error, reload, setData } = useLeaderData<StudiesResponse>("/api/admin/studies")
  const [busy, setBusy] = useState<"adding" | "changing" | null>(null)

  if (!data) return error ? <LoadError message={error} onRetry={reload} /> : <Skeleton className="h-48 rounded-2xl" />
  if (!data.enabled) {
    return (
      <p className="rounded-2xl border-2 border-dashed border-foreground px-4 py-4">
        To add it to our own library, an admin has to run the discipleship and Bible study update first.
      </p>
    )
  }

  const added = new Map(data.studies.map((study) => [study.starter, study]))
  const ours = added.get(lesson.slug)
  const next = series.find((one) => one.position > lesson.position && !added.has(one.slug))

  async function add(published: boolean) {
    if (busy) return
    setBusy(published ? "adding" : "changing")
    try {
      const { id, slug } = await call<{ id: string; slug: string }>("/api/admin/studies", { method: "POST", body: { starter: lesson.slug, published } })
      if (!published) return router.push(`/admin/studies/${id}?edit=1`)
      setData((now) => now && { ...now, studies: [...now.studies, { ...lesson, id, slug, starter: lesson.slug, published }] })
    } catch (failure) {
      toast.error("It wasn't added", { description: messageOf(failure) })
    }
    setBusy(null)
  }

  if (!ours) {
    return (
      <section aria-labelledby="add" className="rounded-2xl border-2 border-foreground bg-secondary px-4 py-5">
        <h2 id="add" className="title-lg">
          You&apos;ve read it. What now?
        </h2>
        <p className="mt-1">Added, everyone sees it on the Study page. If something isn&apos;t how we would say it, change that first.</p>
        <div className="mt-4 grid gap-2.5 sm:flex">
          <Button size="lg" busy={busy === "adding"} busyLabel="Adding" disabled={busy === "changing"} onClick={() => add(true)}>
            Add to our library
          </Button>
          <Button size="lg" variant="outline" busy={busy === "changing"} busyLabel="One moment" disabled={busy === "adding"} onClick={() => add(false)}>
            Change it first
          </Button>
        </div>
      </section>
    )
  }
  return (
    <section aria-labelledby="added" className="space-y-5">
      <div className="rounded-2xl border-2 border-foreground bg-secondary px-4 py-5">
        <h2 id="added" role="status" className="title-lg">
          {ours.published ? "It's in our library" : "It's in our library as a draft"}
        </h2>
        <p className="mt-1">{ours.published ? "Everyone can read it on the Study page." : "Only leaders see it until somebody shows it."}</p>
        <Button variant="outline" className="mt-4" asChild>
          <Link href={`/admin/studies/${ours.id}`}>Open our copy</Link>
        </Button>
      </div>
      {next && (
        <div>
          <h2 className="title-lg mb-3">Read the next one in {lesson.series}</h2>
          <div className="panel overflow-hidden">
            <LessonRow lesson={next} number={next.position} href={`/admin/studies/ready/${next.slug}`} />
          </div>
        </div>
      )}
    </section>
  )
}
