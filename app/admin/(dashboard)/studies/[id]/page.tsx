import type { Metadata } from "next"
import { Suspense } from "react"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { LessonPage } from "@/components/admin/studies/lesson-page"
import { StillLoading } from "@/components/public/still-loading"
import { SERIES_ABOUT } from "@/lib/studies/starters"

export const metadata: Metadata = { title: "Lesson" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, origin] = await Promise.all([params, publicOrigin()])
  return (
    <Suspense>
      <LessonPage key={id} id={id} origin={origin} seriesNames={Object.keys(SERIES_ABOUT)} />
      <StillLoading />
    </Suspense>
  )
}
