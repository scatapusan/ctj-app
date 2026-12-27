import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { pushWalksToSheets } from "@/lib/attend-sheets"
import { coveredBy, lastMetOf, loadDiscipling, NEEDS_UPDATE, withItsMeetings } from "@/lib/discipling"
import { fetchAll } from "@/lib/fetch-all"
import { treatAsMinor, type MilestoneKey } from "@/lib/insights"
import { manilaDay } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { hopesToShow, splitNames } from "@/lib/name-match"
import { briefs, loadFollowUps } from "@/lib/people"
import { loadRoster } from "@/lib/roster"
import { loadLibrary, toBrief } from "@/lib/studies/library"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { lastTimesOf, loadTalks } from "@/lib/talks"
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

/** What they typed in a box for one name. Null when that says there's nobody: "none", "wala pa po". */
const aName = (text: string | null) => (splitNames(text ?? "").length > 0 ? text!.trim() : null)

/** Everyone, who walks with whom, the Lifelines and when they last met. Names only: no number, birthday or address. */
export async function GET() {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  try {
    const [roster, profiles, discipling, library, talks, followUps] = await Promise.all([
      loadRoster(supabase),
      loadProfiles(supabase),
      loadDiscipling(supabase),
      loadLibrary(supabase),
      loadTalks(supabase, manilaDay()),
      loadFollowUps(supabase),
    ])
    const { today, timeline } = roster
    const lately = lastTimesOf(roster, discipling, talks, followUps.rows)
    const { enabled, links, lifelines, met } = discipling
    const brief = await briefs(supabase, roster.people, today)
    const everyone = [...brief.values()]
    const reader = brief.get(guard.session.memberId)!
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
          leader: person.is_admin || person.is_youth_ya_core,
          lastSeen: last ? { name: last.name, day: last.event_date } : null,
          lastMet: lastMet.get(id) ?? null,
          lastOneOnOne: lastOneOnOne.get(id) ?? null,
          ...lately(id),
          covered: covered.get(id) ?? [],
          milestones,
          wrote: {
            discipler: hasDiscipler.has(id) ? null : aName(discipler_name),
            disciples: disciples?.trim() || null,
            prospects: id === reader.memberId ? prospect_disciples : hopesToShow(prospect_disciples, reader, everyone),
            lifelineLeader: inLifeline.has(id) ? null : aName(lifeline_leader),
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
      lifelines: lifelines.map((lifeline) => withItsMeetings(lifeline, met)),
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
  const { disciplerId, discipleId, kind = "disciple", insteadOf } = body
  const ok = isUuid(disciplerId) && isUuid(discipleId) && (kind === "disciple" || kind === "prospect")
  return ok ? { disciplerId, discipleId, kind: kind as "disciple" | "prospect", insteadOf: isUuid(insteadOf) ? insteadOf : null } : null
}

const justChanged = () => NextResponse.json({ error: "Another leader just changed this. Check it, then try again." }, { status: 409 })

/** Another leader was quicker. Who it is now goes along, for the phone to show and to ask about. */
async function someoneElse(supabase: SupabaseClient, memberId: string) {
  const { data } = await supabase.from("members").select("first_name, last_name, nickname").eq("id", memberId).maybeSingle()
  if (!data) return justChanged()
  const { first_name: firstName, last_name: lastName, nickname } = data
  return NextResponse.json(
    { error: `${firstName} ${lastName} disciples them now.`, code: "SOMEONE_ELSE", discipler: { memberId, firstName, lastName, nickname } },
    { status: 409 },
  )
}

/**
 * { disciplerId, discipleId, kind, insteadOf }. 'prospect' is a hope, and several
 * people can have the same one.
 *
 * A new discipler takes the place of the one before. `insteadOf` is who that is
 * as far as the phone knows, left out for nobody. If it's somebody else by then,
 * nothing changes and the answer says who (409, SOMEONE_ELSE): a page that's a
 * minute old mustn't take anyone's disciple away without a word.
 */
export async function POST(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const pair = await readPair(request)
  if (!pair) return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  const { disciplerId, discipleId, kind, insteadOf } = pair
  if (disciplerId === discipleId) return NextResponse.json({ error: "Nobody can be their own discipler. Pick someone else." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const by = guard.session.memberId
  // Whom they're really taken from, for the Undo. The page they were moved on may be older than that.
  const before =
    kind === "disciple" ? await supabase.from("disciples").select("discipler_id").eq("disciple_id", discipleId).eq("kind", kind).maybeSingle() : null
  const { data: now, error } =
    kind === "disciple"
      ? await supabase.rpc("set_discipler", { p_disciple: discipleId, p_discipler: disciplerId, p_by: by, p_before: insteadOf })
      : await supabase
          .from("disciples")
          .upsert(
            { discipler_id: disciplerId, disciple_id: discipleId, kind, created_by: by },
            { onConflict: "discipler_id,disciple_id", ignoreDuplicates: true },
          )
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error?.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
  // A hope that another leader saved in the same second.
  if (error?.code === "23505") return justChanged()
  if (error) {
    console.error("discipler save error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (kind === "prospect") return NextResponse.json({ ok: true })
  if (now !== disciplerId) return someoneElse(supabase, now)
  afterResponse(() => pushWalksToSheets([discipleId, disciplerId, ...(insteadOf ? [insteadOf] : [])]))
  return NextResponse.json({ ok: true, was: before?.data?.discipler_id ?? null })
}

/**
 * { disciplerId, discipleId, kind }. The meetings they had stay. Asked again, it's
 * gone already, unless somebody else disciples them by now: then it says who.
 */
export async function DELETE(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const pair = await readPair(request)
  if (!pair) return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  const { disciplerId, discipleId, kind } = pair

  const supabase = createRouteHandlerClient()
  if (kind === "disciple") {
    // Taken back right after it was done. If it was a hope before, it's one again: see set_discipler.
    const justNow = new Date(Date.now() - 10 * 60_000).toISOString()
    const pairOf = supabase.from("disciples").update({ kind: "prospect", was_hope: false }).eq("discipler_id", disciplerId).eq("disciple_id", discipleId)
    const { data: hopes } = await pairOf.eq("kind", kind).eq("was_hope", true).gt("created_at", justNow).select("id")
    if (hopes?.length) {
      afterResponse(() => pushWalksToSheets([discipleId, disciplerId]))
      return NextResponse.json({ ok: true })
    }
  }
  const removed = await supabase.from("disciples").delete().eq("discipler_id", disciplerId).eq("disciple_id", discipleId).eq("kind", kind).select("id")
  const now =
    kind === "disciple" && removed.data?.length === 0
      ? await supabase.from("disciples").select("discipler_id").eq("disciple_id", discipleId).eq("kind", "disciple").maybeSingle()
      : null
  const error = removed.error ?? now?.error
  if (isMissing(error)) return NextResponse.json({ error: NEEDS_UPDATE }, { status: 409 })
  if (error) {
    console.error("discipler remove error:", error.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (now?.data) return someoneElse(supabase, now.data.discipler_id)
  if (kind === "disciple") afterResponse(() => pushWalksToSheets([discipleId, disciplerId]))
  return NextResponse.json({ ok: true })
}
