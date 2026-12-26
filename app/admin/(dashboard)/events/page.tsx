import type { Metadata } from "next"
import { Suspense } from "react"
import { EventsList } from "@/components/admin/events/events-list"
import { StillLoading } from "@/components/public/still-loading"

export const metadata: Metadata = { title: "Events" }

export default function EventsPage() {
  return (
    <Suspense>
      <EventsList />
      <StillLoading />
    </Suspense>
  )
}
