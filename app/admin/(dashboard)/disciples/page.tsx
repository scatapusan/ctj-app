import type { Metadata } from "next"
import { Suspense } from "react"
import { Disciples } from "@/components/admin/disciples/disciples"
import { publicOrigin } from "@/components/admin/events/public-origin"

export const metadata: Metadata = { title: "Disciples" }

export default async function DisciplesPage() {
  const origin = await publicOrigin()
  return (
    <Suspense>
      <Disciples origin={origin} />
    </Suspense>
  )
}
