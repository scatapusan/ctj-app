import { Suspense } from "react"
import { PrayForOurs } from "@/components/admin/prayers/pray-for-ours"
import { StillLoading } from "@/components/public/still-loading"

/** What's only with the leaders, one at a time, for when they pray together. */
export default function PrayPage() {
  return (
    <Suspense>
      <PrayForOurs />
      <StillLoading />
    </Suspense>
  )
}
