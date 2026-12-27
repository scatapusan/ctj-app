import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { DoorPerson, DoorRefresh, DoorResponse } from "@/lib/api-types"
import { requireRole, requireRoleOrScreen } from "@/lib/admin-auth"
import { arrive, ArrivalFailed } from "@/lib/arrive"
import { pushAttendanceToSheets } from "@/lib/attend-sheets"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { APP_OPENED } from "@/lib/imported"
import { ageGroup, came, onRecord } from "@/lib/insights"
import { addDays, arrivalStamp, manilaDay, nextBirthday, tappedAt } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { signPhotos } from "@/lib/photos"
import { loadRoster, toEventRow, type PersonRow } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * The door.
 *
 * GET    ?eventId=                     everyone a leader might need to tap in
 *        ?eventId=&screen=1            for the big screen: who is here, by first name and initial
 *        ?eventId=&light=1             only who is in and whether the door is
 *                                      closed, for refreshing. No names and no
 *                                      photo links: new links would make every
 *                                      phone download every photo again
 * POST   { eventId, memberId, tappedAt? }  they're here. Works for anyone on
 *                                      file. `tappedAt` is when the leader
 *                                      tapped: it may have waited for signal
 *        { attendanceId }              same, for a row that already exists
 * DELETE ?attendanceId=[&attendedAt=]  undo
 *
 * The list used to hold only people who already had a row for the event. That
 * suited the retreat, where everyone signed up first, and left a leader at a
 * monthly fellowship looking at an empty screen while people walked past.
 *
 * Names only. No phone number, address or birth date is ever sent to this
 * screen, which is why it opens without asking for a PIN.
 *
 * Undo is allowed to whoever can mark (admin or core): the person who needs to
 * fix a mis-tap is the leader who made it, mid-queue. It does not remove the
 * line already copied to the Google Sheet; the next full sync does.
 */

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  // The big screen is told only what it shows, so it needs no PIN. In the browser it's on, the door does.
  const onScreen = params.get("screen") === "1"
  const guard = onScreen || params.get("light") === "1" ? await requireRoleOrScreen() : await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const eventId = params.get("eventId") ?? ""
  if (!isUuid(eventId)) return NextResponse.json({ error: "Which event?" }, { status: 400 })

  const supabase = createRouteHandlerClient()
  if (params.get("light") === "1") {
    const [found, rows] = await Promise.all([
      supabase.from("events").select("*").eq("id", eventId).maybeSingle(),
      supabase.from("attendance").select("id, member_id, status, checked_in_at, attended_at").eq("event_id", eventId),
    ])
    if (found.error || rows.error) {
      console.error("door refresh error:", found.error?.message ?? rows.error?.message)
      return NextResponse.json({ error: "Couldn't refresh the list." }, { status: 500 })
    }
    if (!found.data) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
    const event = toEventRow(found.data)
    const today = manilaDay()
    const response: DoorRefresh = {
      marks: rows.data
        .filter((row) => onRecord(row, event, today))
        .map((row) => ({
          memberId: row.member_id,
          attendanceId: row.id,
          state: came(row) ? "attended" : "registered",
          attendedAt: came(row) ? (row.attended_at ?? row.checked_in_at) : null,
        })),
      headcount: event.headcount,
      doorClosedAt: event.door_closed_at,
      doorClosedBy: event.door_closed_by,
      now: new Date().toISOString(),
    }
    return NextResponse.json(response)
  }

  try {
    const roster = await loadRoster(supabase)
    const event = roster.eventById.get(eventId)
    if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })

    const { data: rows, error } = await supabase
      .from("attendance")
      .select("id, member_id, status, checked_in_at, attended_at, category, is_core, guardian_name")
      .eq("event_id", eventId)
    if (error) throw new Error(error.message)
    const rowOf = new Map(rows.filter((row) => onRecord(row, event, roster.today)).map((row) => [row.member_id as string, row]))

    const retreat = event.registration_mode === "retreat"
    // A retreat needs answers (guardian, category) that only its form collects,
    // so its door list is the sign-up list. Everyone else is a walk-in.
    // And the big screen shows who is here, by first name and initial.
    const isHere = (person: PersonRow) => came((rowOf.get(person.id) ?? { status: "none" }) as { status?: string | null })
    const people = onScreen ? roster.people.filter(isHere) : retreat ? roster.people.filter((person) => rowOf.has(person.id)) : roster.people

    const before = roster.timeline.held.filter((held) => held.id !== eventId && held.event_date <= event.event_date)
    const recentIds = new Set(before.slice(-3).flatMap((held) => roster.timeline.attendees(held.id)))
    const lastSeenOf = new Map<string, { name: string; day: string }>()
    for (const held of before) {
      for (const memberId of roster.timeline.attendees(held.id)) {
        lastSeenOf.set(memberId, { name: held.name, day: held.event_date })
      }
    }
    const firstTimers = new Set(roster.timeline.firstTimers(eventId))
    const greetFrom = addDays(before.at(-1)?.event_date ?? addDays(event.event_date, -30), 1)
    const signed = await signPhotos(supabase, onScreen ? [] : people.map((person) => person.photo_url))

    const list: DoorPerson[] = people.map((person) => {
      const row = rowOf.get(person.id)
      const attended = row ? came(row as { status?: string | null }) : false
      const birthday = person.birthdate ? nextBirthday(person.birthdate, greetFrom) : null
      const lastSeen = lastSeenOf.get(person.id) ?? null
      return {
        memberId: person.id,
        attendanceId: (row?.id as string | undefined) ?? null,
        firstName: person.first_name,
        lastName: onScreen ? person.last_name.slice(0, 1) : person.last_name,
        nickname: person.nickname,
        photoUrl: person.photo_url ? (signed.get(person.photo_url) ?? null) : null,
        group: ageGroup(person.birthdate, event.event_date),
        core: retreat ? row?.is_core === true : person.is_youth_ya_core,
        // For whoever isn't in yet, what it will be once they are.
        isNew: attended ? firstTimers.has(person.id) : !lastSeen && (person.is_guest === true || person.created_at >= APP_OPENED),
        state: !row ? "none" : attended ? "attended" : "registered",
        attendedAt: attended ? ((row!.attended_at ?? row!.checked_in_at) as string) : null,
        lastSeen: onScreen ? null : lastSeen,
        recent: recentIds.has(person.id),
        birthday: !onScreen && birthday !== null && birthday <= event.event_date,
        retreat: retreat
          ? { category: (row?.category as "youth" | "ya" | null) ?? null, hasGuardian: Boolean(row?.guardian_name) }
          : null,
      }
    })

    const { error: probe } = await supabase.from("events").select("headcount").limit(1)
    const response: DoorResponse = {
      event: toConsoleEvent(event, countByEvent(roster.attendance).get(eventId), roster.today),
      people: list,
      canSaveHeadcount: !isMissing(probe),
      now: new Date().toISOString(),
    }
    return NextResponse.json(response)
  } catch (error) {
    // Never an empty or half-named list. At the door that reads as "nobody
    // signed up", which is the most alarming way to say "weak signal".
    console.error("door list error:", error)
    return NextResponse.json({ error: "Couldn't load the list. Please try again." }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const supabase = createRouteHandlerClient()
  let { eventId, memberId } = body
  if (isUuid(body.attendanceId)) {
    const { data: row, error } = await supabase.from("attendance").select("event_id, member_id").eq("id", body.attendanceId).maybeSingle()
    if (error) return notSaved(error)
    if (!row) return NextResponse.json({ error: "That sign-up is no longer there." }, { status: 404 })
    eventId = row.event_id
    memberId = row.member_id
  }
  if (!isUuid(eventId) || !isUuid(memberId)) return NextResponse.json({ error: "Missing person or event." }, { status: 400 })

  const { data: event, error: eventError } = await supabase.from("events").select("*").eq("id", eventId).maybeSingle()
  if (eventError) return notSaved(eventError)
  if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  // Adding someone to last month's list says they were there last month, not today.
  const at = arrivalStamp(event.event_date, event.start_time, tappedAt(body.tappedAt, event.event_date))

  try {
    // `already`: another leader got there first, or they checked in themselves. The
    // reply says when, so nobody "undoes" a mark that was right.
    const { attendanceId, at: attendedAt, already } = await arrive(supabase, {
      eventId,
      memberId,
      at,
      signedUpOnly: event.registration_mode === "retreat",
    })
    if (!already) {
      afterResponse(async () => {
        const { data: member } = await supabase.from("members").select("first_name, last_name, email").eq("id", memberId).maybeSingle()
        if (member) await pushAttendanceToSheets(supabase, member, eventId, attendedAt)
      })
    }
    return NextResponse.json({ ok: true, already, attendanceId, attendedAt })
  } catch (error) {
    const code = error instanceof ArrivalFailed ? error.code : undefined
    if (code === "NOT_SIGNED_UP") {
      return NextResponse.json(
        { error: "They haven't signed up for the retreat yet. Use Walk-in, so we have their guardian's number." },
        { status: 409 },
      )
    }
    if (code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
    return notSaved(error)
  }
}

function notSaved(error: unknown): NextResponse {
  console.error("mark error:", error instanceof Error ? error.message : error)
  return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
}

export async function DELETE(request: Request) {
  const guard = await requireRoleOrScreen()
  if (!guard.ok) return guard.response

  const params = new URL(request.url).searchParams
  const attendanceId = params.get("attendanceId")
  // The mark this leader is undoing. If someone else has re-marked the person
  // since, the times differ and their mark stands.
  const attendedAt = params.get("attendedAt")
  if (!isUuid(attendanceId)) return NextResponse.json({ error: "Missing person." }, { status: 400 })

  const supabase = createRouteHandlerClient()
  const { data: row, error } = await supabase
    .from("attendance")
    .select("id, event_id, status, checked_in_at, attended_at")
    .eq("id", attendanceId)
    .maybeSingle()
  if (error) {
    console.error("undo read error:", error.message)
    return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
  }
  // Already gone: that's what was asked for.
  if (!row) return NextResponse.json({ ok: true, state: "none" })
  if (came(row) && attendedAt && new Date(attendedAt).getTime() !== new Date(row.attended_at ?? row.checked_in_at).getTime()) {
    return NextResponse.json({ error: "Another leader marked them after you did, so their mark was kept." }, { status: 409 })
  }

  // Not a guess to make when the database is busy: on a retreat, taking the row for
  // an ordinary one would delete a sign-up with a parent's number in it.
  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("registration_mode, event_date")
    .eq("id", row.event_id)
    .maybeSingle()
  if (eventError || !event) {
    console.error("undo event read error:", eventError?.message)
    return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
  }
  // Once a fellowship is over, the list doesn't say who only meant to come.
  const signedUp = onRecord({ status: "registered" }, event, manilaDay()) ? "registered" : "none"
  if (!came(row)) return NextResponse.json({ ok: true, state: signedUp })

  // Were they on the list before they arrived? A row made by the mark itself has
  // the same time twice; one made by a sign-up or "I'm coming" is older.
  const signedUpFirst =
    event.registration_mode === "retreat" ||
    Math.abs(new Date(row.attended_at ?? row.checked_in_at).getTime() - new Date(row.checked_in_at).getTime()) > 5000

  // If not, there is nothing to go back to: the row itself is the mistake.
  // Leaving it as "registered" told the person they were already checked in
  // when they weren't.
  if (!signedUpFirst) {
    const { error: deleteError } = await supabase.from("attendance").delete().eq("id", row.id)
    if (deleteError) {
      console.error("undo delete error:", deleteError.message)
      return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
    }
    return NextResponse.json({ ok: true, state: "none" })
  }

  // Back to the sign-up list, with every answer they gave untouched.
  const { error: updateError } = await supabase
    .from("attendance")
    .update({ status: "registered", attended_at: null })
    .eq("id", row.id)
    .eq("status", "attended")
  if (updateError) {
    console.error("undo update error:", updateError.message)
    return NextResponse.json({ error: "Couldn't undo that. Please try again." }, { status: 500 })
  }
  return NextResponse.json({ ok: true, state: signedUp })
}
