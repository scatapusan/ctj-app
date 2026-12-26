import type { Metadata } from "next"
import { MyWalk } from "@/components/public/me/my-walk"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { manilaDay } from "@/lib/manila"

export const metadata: Metadata = {
  title: "My page",
  description: "The events you've been to at CTJCC Marikina, and your details.",
}

// "This year" has to be this year, not the year the app was last deployed.
export const dynamic = "force-dynamic"

export default function MePage() {
  return (
    <SteadyTaps>
      <MyWalk today={manilaDay()} />
    </SteadyTaps>
  )
}
