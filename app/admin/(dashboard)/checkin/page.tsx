import { Suspense } from "react"
import type { Metadata } from "next"
import { Door } from "@/components/admin/door/door"
import { StillLoading } from "@/components/public/still-loading"

export const metadata: Metadata = { title: "Door" }

export default function DoorPage() {
  return (
    <Suspense>
      <Door />
      <StillLoading />
    </Suspense>
  )
}
