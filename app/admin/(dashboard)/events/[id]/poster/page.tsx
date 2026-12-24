import type { Metadata } from "next"
import { EventPoster } from "@/components/admin/events/event-poster"
import { publicOrigin } from "@/components/admin/events/public-origin"

export const metadata: Metadata = { title: "Poster" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, origin] = await Promise.all([params, publicOrigin()])
  return <EventPoster id={id} origin={origin} />
}
