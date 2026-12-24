import type { Metadata } from "next"
import { PersonPage } from "@/components/admin/people/person-page"

// No name in the title: it would end up in the browser's history.
export const metadata: Metadata = { title: "Person" }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  // Keyed, so nothing from one person's page can carry over to the next.
  return <PersonPage key={id} id={id} />
}
