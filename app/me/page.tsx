import type { Metadata } from "next"
import { MyWalk } from "@/components/public/me/my-walk"
import { SteadyTaps } from "@/components/ui/steady-taps"
import type { KnownPerson } from "@/lib/api-types"
import { toKnownPeople } from "@/lib/check-in"
import { manilaDay } from "@/lib/manila"
import { rememberedIds } from "@/lib/people-cookie"
import { createRouteHandlerClient } from "@/lib/supabase-server"

export const metadata: Metadata = {
  title: "My page",
  description: "Who walks with you at CTJCC Marikina, the events you've been to, and your details.",
}

// "This year" has to be this year, not the year the app was last deployed.
export const dynamic = "force-dynamic"

/** Whom this phone remembers, so they only have to type their PIN. Nobody, if we can't tell. */
async function whoWeKnow(): Promise<KnownPerson[]> {
  const ids = await rememberedIds()
  if (ids.length === 0) return []
  const supabase = createRouteHandlerClient()
  const { data, error } = await supabase.from("members").select("id, first_name, last_name, birthdate").in("id", ids)
  if (error) {
    console.error("remembered people failed:", error.message)
    return []
  }
  return toKnownPeople(supabase, ids.flatMap((id) => data.find((member) => member.id === id) ?? []), null)
}

export default async function MePage() {
  return (
    <SteadyTaps>
      <MyWalk today={manilaDay()} remembered={await whoWeKnow()} />
    </SteadyTaps>
  )
}
