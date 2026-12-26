import type { Metadata } from "next"
import { Suspense } from "react"
import { PrayersPage } from "@/components/admin/prayers/prayers"
import { StillLoading } from "@/components/public/still-loading"

export const metadata: Metadata = { title: "Prayers" }

export default function Prayers() {
  return (
    <Suspense>
      <PrayersPage />
      <StillLoading />
    </Suspense>
  )
}
