import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { coveredBy, lastMetOf, loadDiscipling, NEEDS_UPDATE } from "@/lib/discipling"
import { LATEST } from "@/lib/discipling-rules"
import { fetchAll } from "@/lib/fetch-all"
import { treatAsMinor, type MilestoneKey } from "@/lib/insights"
import { isMissing } from "@/lib/migrated"
import { briefs } from "@/lib/people"
import { loadRoster } from "@/lib/roster"
import { loadLibrary, toBrief } from "@/lib/studies/library"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type ProfileRow = Record<MilestoneKey, boolean> & {
  id: string
  discipler_name: string | null
  disciples: string | null
  prospect_disciples: string | null
  lifeline_leader: string | null
}

const loadProfiles = (supabase: SupabaseClient) =>
  fetchAll<ProfileRow>((from, to) =>
    supabase
      .from("members")
      .select(
        "id, discipler_name, disciples, prospect_disciples, lifeline_leader, completed_reach, completed_fresh_start, completed_freedom_day, completed_grand_day, baptized_in_water",
      )
      .order("id")
      .range(from, to)
      .returns<ProfileRow[]>(),
  )

/** Everyone, who walks with whom, the Lifelines and when they last met. Names only: no number, birthday or address. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, profiles, discipling, library] = await Promise.all([
      loadRoster(supabase),
      loadProfiles(supabase),
      loadDiscipling(supabase),
      loadLibrary(supabase),
    ])
    const { today, timeline } = roster
    const { enabled, links, lifelines, met } = discipling
    const brief = await briefs(supabase, roster.people, today)
    const profileOf = new Map(profiles.map((profile) => [profile.id, profile]))
    const lastMet = lastMetOf(met)
    const lastOneOnOne = lastMetOf(met.filter((one) => one.lifelineId === null))
    const covered = coveredBy(met)
    const hasDiscipler = new Set(links.filter((link) => link.kind === "disciple").map((link) => link.discipleId))
    const inLifeline = new Set(lifelines.filter((one) => one.active).flatMap((one) => one.people.map((person) => person.memberId)))

    const newestFirst = [...roster.people].sort((a, b) => b.created_at.localeCompare(a.created_at) || a.first_name.localeCompare(b.first_name))
    const people = newestFirst.flatMap((person): DisciplePerson[] => {
      const profile = profileOf.get(person.id)
      // Added in the moment between the two questions. They'll be there next time.
      if (!profile) return []
      const { id, discipler_name, disciples, prospect_disciples, lifeline_leader, ...milestones } = profile
      const { last } = timeline.progress(id)
      return [
        {
          ...brief.get(id)!,
          minor: treatAsMinor(person.birthdate, today),
          guest: person.is_guest === true,
          lastSeen: last ? { name: last.name, day: last.event_date } : null,
          lastMet: lastMet.get(id) ?? null,
          lastOneOnOne: lastOneOnOne.get(id) ?? null,
          covered: covered.get(id) ?? [],
          milestones,
          wrote: {
            discipler: hasDiscipler.has(id) ? null : discipler_name?.trim() || null,
            disciples: disciples?.trim() || null,
            prospects: prospect_disciples?.trim() || null,
            lifelineLeader: inLifeline.has(id) ? null : lifeline_leader?.trim() || null,
          },
        },
      ]
    })

    const response: DisciplesResponse = {
      enabled,
      today,
      people,
      // Nobody is told that someone hopes to disciple them, and leaders are somebody's hope too.
      links: links.filter((link) => link.kind === "disciple" || link.discipleId !== guard.session.memberId),
      lifelines: lifelines.map((lifeline) => ({ ...lifeline, met: met.filter((one) => one.lifelineId === lifeline.id).slice(0, LATEST) })),
      studies: library.studies.filter((study) => study.published).map(toBrief),
      thisWeekId: library.thisWeekId,
    }
    return NextResponse.json(response)
  } catch (error) {
    console.error("disciples error:", error)
    return NextResponse.json({ error: "Couldn't load this. Please try again." }, { status: 500 })
  }
}

async function readPair(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const { disciplerId, discipleId, kind = "disciple" } = body
  const ok = isUuid(disciplerId) && isUuid(discipleId) && (kind === "disciple" || kind === "prospect")
  return ok ? { disciplerId, discipleId, kind: kind as "disciple" | "prospect" } : null
}

/**
 * { disciplerId, discipleId, kind }. A new discipler takes the place of the one
 * before. 'prospect' is a hope, and several people can have the same one.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const pair = await readPair(request)
  if (!pair) return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  const { disciplerId, discipleId, kind } = pair
  if (disciplerId === discipleId) return NextResponse.json({ error: "Nobody can be their own discipler. Pick someone else." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const by = guard.session.memberId
  const { error } =
    kind === "disciple"
      ? await supabase.rpc("set_discipler", { p_disciple: discipleId, p_discipler: disciplerId, p_by: by })
      : await supabase
          .from("disciples")
          .upsert(
            { discipler_id: disciplerId, disciple_id: discipleId, kind, created_by: by },
            { onConflict: "discipler_id,disciple_id", ignoreDuplicates: true },
          )
  if (!error) return NextResponse.json({ ok: true })
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
  // Two leaders at the same moment.
  if (error.code === "23505") return NextResponse.json({ error: "Another leader just changed this. Check it, then try again." }, { status: 409 })
  console.error("discipler save error:", error.message)
  return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
}

/** { disciplerId, discipleId }. The meetings they had stay. */
export async function DELETE(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const pair = await readPair(request)
  if (!pair) return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })

  const { error } = await createRouteHandlerClient()
    .from("disciples")
    .delete()
    .eq("discipler_id", pair.disciplerId)
    .eq("disciple_id", pair.discipleId)
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error) {
    console.error("discipler remove error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true })
}
