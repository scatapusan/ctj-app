import type { Metadata } from "next"
import { Suspense } from "react"
import { LessonLibrary } from "@/components/admin/studies/library"
import { StillLoading } from "@/components/public/still-loading"
import { SERIES_ABOUT, starterBriefs } from "@/lib/studies/starters"

export const metadata: Metadata = { title: "Lessons" }

export default function StudiesPage() {
  return (
    <Suspense>
      <LessonLibrary starters={starterBriefs()} about={SERIES_ABOUT} />
      <StillLoading />
    </Suspense>
  )
}
