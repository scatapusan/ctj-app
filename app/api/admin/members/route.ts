import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { PersonListItem } from "@/lib/api-types"
import { fetchAll } from "@/lib/fetch-all"
import { careKind, type MilestoneKey } from "@/lib/insights"
import { briefs } from "@/lib/people"
import { UNSET_PIN } from "@/lib/pin"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"

type Milestones = Record<MilestoneKey, boolean>
type MilestoneRow = Milestones & { id: string; pin: string }

/**
 * Everyone, for the People list. Names, Youth or YA, and when they were last
 * seen. This used to send every member's address, birthday, phone number and
 * parents' names to the browser just to draw a list of names.
 */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, marks] = await Promise.all([
      loadRoster(supabase),
      fetchAll<MilestoneRow>((from, to) =>
        supabase
          .from("members")
          .select("id, pin, completed_reach, completed_fresh_start, completed_freedom_day, completed_grand_day, baptized_in_water")
          .order("id")
          .range(from, to)
          .returns<MilestoneRow[]>(),
      ),
    ])
    const { timeline } = roster
    const markOf = new Map(marks.map((mark) => [mark.id, mark]))
    const brief = await briefs(supabase, roster.people, roster.today)

    const people: (PersonListItem & { pinUnset: boolean })[] = roster.people.map((person) => {
      const progress = timeline.progress(person.id)
      const { id, pin, ...milestones } = markOf.get(person.id)!
      void id
      return {
        ...brief.get(person.id)!,
        guest: person.is_guest === true,
        admin: person.is_admin,
        steps: progress.steps,
        lastSeen: progress.last ? { name: progress.last.name, day: progress.last.event_date } : null,
        kind: careKind(progress),
        milestones,
        pinUnset: pin === UNSET_PIN && person.is_guest !== true,
      }
    })
    return NextResponse.json({ people })
  } catch (error) {
    console.error("people list error:", error)
    return NextResponse.json({ error: "Couldn't load people. Please try again." }, { status: 500 })
  }
}
