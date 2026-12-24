import type { Metadata } from "next"
import { Games } from "@/components/admin/games/games"

export const metadata: Metadata = { title: "Groups and draws" }

export default function GamesPage() {
  return <Games />
}
