import type { Metadata } from "next"
import { publicOrigin } from "@/components/admin/events/public-origin"
import { Home } from "@/components/admin/home/home"

export const metadata: Metadata = { title: "Home" }

export default async function HomePage() {
  return <Home origin={await publicOrigin()} />
}
