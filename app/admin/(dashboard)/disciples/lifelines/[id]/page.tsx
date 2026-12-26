import type { Metadata } from "next"
import { LifelinePage } from "@/components/admin/disciples/lifeline-page"
import { publicOrigin } from "@/components/admin/events/public-origin"

export const metadata: Metadata = { title: "Lifeline" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, origin] = await Promise.all([params, publicOrigin()])
  // Keyed, so nothing from one Lifeline's page can carry over to the next.
  return <LifelinePage key={id} id={id} origin={origin} />
}
