import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import type { Recap } from "@/lib/api-types"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { fetchAll } from "@/lib/fetch-all"
import { ageGroup, treatAsMinor } from "@/lib/insights"
import { addDays, nextBirthday } from "@/lib/manila"
import { briefs } from "@/lib/people"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

type Params = { params: Promise<{ id: string }> }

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

    const minors = here.filter((person) => treatAsMinor(person.birthdate, day)).map((person) => person.id)
    const contacts = await fetchAll<{ id: string; emergency_contact_number: string | null }>((from, to) =>
      supabase
        .from("members")
        .select("id, emergency_contact_number")
        .not("emergency_contact_number", "is", null)
        .order("id")
        .range(from, to)
        .returns<{ id: string; emergency_contact_number: string | null }[]>(),
    )
    const covered = new Set(contacts.map((contact) => contact.id))

    const brief = await briefs(supabase, here, day)
    const groups = here.map((person) => ageGroup(person.birthdate, day))
    const next = roster.events
      .filter((other) => other.event_date > day && other.event_date >= roster.today && other.is_active)
      .sort((a, b) => a.event_date.localeCompare(b.event_date))[0]

    const recap: Recap = {
      event: toConsoleEvent(event, countByEvent(roster.attendance).get(id), roster.today),
      youth: groups.filter((group) => group === "youth").length,
      ya: groups.filter((group) => group === "ya").length,
      otherAges: groups.filter((group) => group === null || group === "kids").length,
      firstTimers: here.filter((person) => newIds.has(person.id)).map((person) => brief.get(person.id)!),
      cameBack: cameBack.map((person) => brief.get(person.id)!),
      birthdays: birthdays.map((person) => brief.get(person.id)!),
      noGuardian: minors.filter((memberId) => !covered.has(memberId)).length,
      next: next ? { name: next.name, day: next.event_date, startTime: next.start_time } : null,
    }
    return NextResponse.json(recap)
  } catch (error) {
    console.error("recap error:", error)
    return NextResponse.json({ error: "Couldn't load the recap. Please try again." }, { status: 500 })
  }
}
