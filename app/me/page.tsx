import type { Metadata } from "next"
import { MyWalk } from "@/components/public/me/my-walk"
import { manilaDay } from "@/lib/manila"

export const metadata: Metadata = {
  title: "Ang lakad ko",
  description: "Ang mga event na napuntahan mo sa CTJCC Marikina, at ang details mo.",
}

// "This year" has to be this year, not the year the app was last deployed.
export const dynamic = "force-dynamic"

export default function MePage() {
  return <MyWalk today={manilaDay()} />
}
