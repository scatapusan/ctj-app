import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { Recap } from "@/lib/api-types"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { fetchAll } from "@/lib/fetch-all"
import { ageGroup, treatAsMinor } from "@/lib/insights"
import { addDays, nextBirthday } from "@/lib/manila"
import { nextFellowship } from "@/lib/next-fellowship"
import { briefs } from "@/lib/people"
import { loadRoster, type PersonRow } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

interface SignUpAnswers {
  id: string
  member_id: string
  birthdate?: string | null
}

/** How it went: who came, who was new, who came back, whose birthday it is. */
export async function GET(_request: Request, { params }: Params) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (!isUuid(id)) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

  const supabase = createRouteHandlerClient()
  try {
    const roster = await loadRoster(supabase)
    const event = roster.eventById.get(id)
    if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

    const { timeline, personById } = roster
    const day = event.event_date
    const here = timeline.attendees(id).map((memberId) => personById.get(memberId)).filter((p) => p !== undefined)
    const newIds = new Set(timeline.firstTimers(id))
    const index = timeline.held.findIndex((held) => held.id === id)
    const before = index === -1 ? [] : timeline.held.slice(0, index)
    const lastTwo = before.slice(-2)
    const cameBack = here.filter(
      (person) =>
        !newIds.has(person.id) &&
        lastTwo.length === 2 &&
        lastTwo.every((held) => !timeline.attendees(held.id).includes(person.id)) &&
        before.some((held) => timeline.attendees(held.id).includes(person.id)),
    )
    const greetFrom = addDays(before.at(-1)?.event_date ?? addDays(day, -30), 1)
    const birthdays = here.filter((person) => {
      const birthday = person.birthdate && nextBirthday(person.birthdate, greetFrom)
      return birthday && birthday <= day
    })

    const [contacts, answers, fromSignUps] = await Promise.all([
      fetchAll<{ id: string; emergency_contact_number: string | null }>((from, to) =>
        supabase
          .from("members")
          .select("id, emergency_contact_number")
          .not("emergency_contact_number", "is", null)
          .order("id")
          .range(from, to)
          .returns<{ id: string; emergency_contact_number: string | null }[]>(),
      ),
      // "*" because the birthday they gave for this event is a newer column.
      fetchAll<SignUpAnswers>((from, to) =>
        supabase.from("attendance").select("*").eq("event_id", id).order("id").range(from, to).returns<SignUpAnswers[]>(),
      ),
      // Given at any event. It's the number a leader is shown on their page.
      fetchAll<{ id: string; member_id: string }>((from, to) =>
        supabase
          .from("attendance")
          .select("id, member_id")
          .not("guardian_contact", "is", null)
          .order("id")
          .range(from, to)
          .returns<{ id: string; member_id: string }[]>(),
      ),
    ])
    const answersOf = new Map(answers.map((row) => [row.member_id, row]))
    const birthdayOf = (person: PersonRow) => person.birthdate ?? answersOf.get(person.id)?.birthdate ?? null
    const covered = new Set([...contacts.map((contact) => contact.id), ...fromSignUps.map((row) => row.member_id)])
    const noGuardian = here.filter((person) => treatAsMinor(birthdayOf(person), day) && !covered.has(person.id)).length

    const brief = await briefs(supabase, here, day)
    const groups = here.map((person) => ageGroup(birthdayOf(person), day))

    const recap: Recap = {
      event: toConsoleEvent(event, countByEvent(roster.attendance).get(id), roster.today),
      youth: groups.filter((group) => group === "youth").length,
      ya: groups.filter((group) => group === "ya").length,
      kids: groups.filter((group) => group === "kids").length,
      noBirthday: groups.filter((group) => group === null).length,
      firstTimers: here.filter((person) => newIds.has(person.id)).map((person) => brief.get(person.id)!),
      cameBack: cameBack.map((person) => brief.get(person.id)!),
      birthdays: birthdays.map((person) => brief.get(person.id)!),
      noGuardian,
      next: nextFellowship(roster.events, { after: day }),
    }
    return NextResponse.json(recap)
  } catch (error) {
    console.error("recap error:", error)
    return NextResponse.json({ error: "Couldn't load the recap. Please try again." }, { status: 500 })
  }
}
