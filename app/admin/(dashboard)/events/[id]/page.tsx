import type { Metadata } from "next"
import { Suspense } from "react"
import { EventPage } from "@/components/admin/events/event-page"
import { publicOrigin } from "@/components/admin/events/public-origin"

export const metadata: Metadata = { title: "Event" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, origin] = await Promise.all([params, publicOrigin()])
  return (
    <Suspense>
      <EventPage id={id} origin={origin} />
    </Suspense>
  )
}
