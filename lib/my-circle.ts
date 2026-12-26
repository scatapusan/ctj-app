import type { SupabaseClient } from "@supabase/supabase-js"
import type { Lifeline, LifelineRole, Met, MyCircle, MyLifeline } from "@/lib/api-types"
import { lastInitial } from "@/lib/check-in"
import { coveredBy, loadDiscipling, type Discipling } from "@/lib/discipling"
import { leads, nextStudy, whatTheyRead } from "@/lib/discipling-rules"
import { fetchAll } from "@/lib/fetch-all"
import { treatAsMinor } from "@/lib/insights"
import { manilaDay, parseDay } from "@/lib/manila"
import { loadLibrary, toBrief, type Library } from "@/lib/studies/library"

/**
 * What someone sees of it all on their own page: their Lifeline, who disciples
 * them, and the people they disciple. Server only.
 *
 * A member isn't a leader. They get names, when they met and what they read, and
 * nothing else about anybody. And nobody is told who hopes to disciple them:
 * that's a hope a leader is still praying about.
 */

interface PersonRow {
  id: string
  first_name: string
  last_name: string
  birthdate: string | null
}

/** What `circleOf` looks in. It's everyone's, so it never leaves the server. */
export interface Everything {
  discipling: Discipling
  library: Library
  people: PersonRow[]
}

export async function loadEverything(supabase: SupabaseClient): Promise<Everything> {
  const [discipling, library, people] = await Promise.all([
    loadDiscipling(supabase),
    loadLibrary(supabase),
    fetchAll<PersonRow>((from, to) =>
      supabase.from("members").select("id, first_name, last_name, birthdate").order("id").range(from, to).returns<PersonRow[]>(),
    ),
  ])
  return { discipling, library, people }
}

const firstName = (person: PersonRow) => person.first_name.trim()
/** 'Hannah P.' */
const shortName = (person: PersonRow) => `${firstName(person)} ${lastInitial(person)}`.trim()

/** One person's part in it. Null until the discipleship and Bible study update has run. */
export function circleOf(memberId: string, { discipling, library, people }: Everything, today: string = manilaDay()): MyCircle | null {
  const { enabled, links, lifelines, met } = discipling
  if (!enabled) return null

  const personOf = new Map(people.map((person) => [person.id, person]))
  const named = (ids: string[]) =>
    ids.flatMap((id) => personOf.get(id) ?? []).sort((a, b) => firstName(a).localeCompare(firstName(b)) || a.last_name.localeCompare(b.last_name))

  const lessons = library.studies.filter((study) => study.published).map(toBrief)
  const lesson = (id: string | null) => lessons.find((study) => study.id === id) ?? null
  /** `met` has the newest first. */
  const lastTime = (which: (meeting: Met) => boolean) => {
    const latest = met.find(which)
    return latest ? { day: latest.day, what: whatTheyRead(latest, library.studies) } : null
  }

  const weekday = parseDay(today)!.getUTCDay()
  const daysAway = ({ day }: Lifeline) => (day === null ? 7 : (day - weekday + 7) % 7)
  const roleIn = (lifeline: Lifeline) => lifeline.people.find((one) => one.memberId === memberId)?.role

  function toMine(lifeline: Lifeline): MyLifeline {
    const iLead = leads(roleIn(lifeline)!)
    const others = (role: LifelineRole) =>
      named(lifeline.people.filter((one) => one.role === role && one.memberId !== memberId).map((one) => one.memberId))
    const members = others("member")
    const twice = (person: PersonRow) => members.filter((one) => firstName(one) === firstName(person)).length > 1
    const memberIdOf = (person: PersonRow) => (iLead ? person.id : null)
    return {
      id: lifeline.id,
      name: lifeline.name,
      day: lifeline.day,
      startTime: lifeline.startTime,
      place: lifeline.place,
      leads: iLead,
      leaders: [...others("leader"), ...others("co_leader")].map((person) => ({ memberId: memberIdOf(person), name: shortName(person) })),
      people: members.map((person) => ({
        memberId: memberIdOf(person),
        name: iLead || twice(person) ? shortName(person) : firstName(person),
      })),
      study: lesson(lifeline.studyId ?? library.thisWeekId),
      lastMet: lastTime((meeting) => meeting.lifelineId === lifeline.id),
    }
  }

  const walking = links.filter((link) => link.kind === "disciple")
  const discipler = walking.find((link) => link.discipleId === memberId)
  const read = coveredBy(met)

  return {
    discipler: discipler ? (named([discipler.disciplerId]).map(shortName)[0] ?? null) : null,
    lifelines: lifelines
      .filter((lifeline) => lifeline.active && roleIn(lifeline))
      .sort((a, b) => daysAway(a) - daysAway(b))
      .map(toMine),
    disciples: named(walking.filter((link) => link.disciplerId === memberId).map((link) => link.discipleId)).map((person) => {
      const withMe = (meeting: Met) => meeting.lifelineId === null && meeting.ledBy === memberId && meeting.people.includes(person.id)
      return {
        memberId: person.id,
        name: shortName(person),
        minor: treatAsMinor(person.birthdate, today),
        lastMet: lastTime(withMe),
        // On from what the two of them last read, leaving out what this person has read at a Lifeline or with someone else.
        next: nextStudy(lessons, [met.find(withMe)?.studyId ?? "", ...(read.get(person.id) ?? [])]),
      }
    }),
    thisWeek: lesson(library.thisWeekId),
  }
}
