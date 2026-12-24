import { NextResponse } from "next/server"
import { afterResponse } from "@/lib/after-response"
import type { DoorMark, DoorPerson, DoorResponse } from "@/lib/api-types"
import { requireRole } from "@/lib/admin-auth"
import { pushAttendanceToSheets } from "@/lib/attend-sheets"
import { countByEvent, toConsoleEvent } from "@/lib/console-events"
import { ageGroup, came } from "@/lib/insights"
import { addDays, arrivalStamp, manilaDay, nextBirthday, tappedAt } from "@/lib/manila"
import { isMissing } from "@/lib/migrated"
import { signPhotos } from "@/lib/photos"
import { loadRoster } from "@/lib/roster"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * The door.
 *
 * GET    ?eventId=                     everyone a leader might need to tap in
 *        ?eventId=&light=1             only who is in, for refreshing. No names
 *                                      and no photo links: new links would make
 *                                      every phone download every photo again
 * POST   { eventId, memberId, tappedAt? }  they're here. Works for anyone on
 *                                      file. `tappedAt` is for a tap that waited
 *                                      on the phone for signal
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
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const params = new URL(request.url).searchParams
  const eventId = params.get("eventId") ?? ""
  if (!isUuid(eventId)) return NextResponse.json({ error: "Which event?" }, { status: 400 })

  const supabase = createRouteHandlerClient()
  if (params.get("light") === "1") {
    const { data, error } = await supabase
      .from("attendance")
      .select("id, member_id, status, checked_in_at, attended_at")
      .eq("event_id", eventId)
    if (error) {
      console.error("door refresh error:", error.message)
      return NextResponse.json({ error: "Couldn't refresh the list." }, { status: 500 })
    }
    const marks: DoorMark[] = (data ?? []).map((row) => {
      const attended = came(row as { status?: string | null })
      return {
        memberId: row.member_id as string,
        attendanceId: row.id as string,
        state: attended ? "attended" : "registered",
        attendedAt: attended ? ((row.attended_at ?? row.checked_in_at) as string) : null,
      }
    })
    return NextResponse.json({ marks })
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
    const rowOf = new Map((rows ?? []).map((row) => [row.member_id as string, row]))

    const retreat = event.registration_mode === "retreat"
    // A retreat needs answers (guardian, category) that only its form collects,
    // so its door list is the sign-up list. Everyone else is a walk-in.
    const people = retreat ? roster.people.filter((person) => rowOf.has(person.id)) : roster.people

    const before = roster.timeline.held.filter((held) => held.id !== eventId && held.event_date <= event.event_date)
    const recentIds = new Set(before.slice(-3).flatMap((held) => roster.timeline.attendees(held.id)))
    const lastSeenOf = new Map<string, { name: string; day: string }>()
    for (const held of before) {
      for (const memberId of roster.timeline.attendees(held.id)) {
        lastSeenOf.set(memberId, { name: held.name, day: held.event_date })
      }
    }
    const greetFrom = addDays(before.at(-1)?.event_date ?? addDays(event.event_date, -30), 1)
    const signed = await signPhotos(supabase, people.map((person) => person.photo_url))

    const list: DoorPerson[] = people.map((person) => {
      const row = rowOf.get(person.id)
      const attended = row ? came(row as { status?: string | null }) : false
      const birthday = person.birthdate ? nextBirthday(person.birthdate, greetFrom) : null
      const lastSeen = lastSeenOf.get(person.id) ?? null
      const joinedForThis = row ? manilaDay(person.created_at) === manilaDay(row.checked_in_at as string) : false
      return {
        memberId: person.id,
        attendanceId: (row?.id as string | undefined) ?? null,
        firstName: person.first_name,
        lastName: person.last_name,
        nickname: person.nickname,
        photoUrl: person.photo_url ? (signed.get(person.photo_url) ?? null) : null,
        group: ageGroup(person.birthdate, event.event_date),
        core: retreat ? row?.is_core === true : person.is_youth_ya_core,
        isNew: !lastSeen && (person.is_guest === true || joinedForThis),
        state: !row ? "none" : attended ? "attended" : "registered",
        attendedAt: attended ? ((row!.attended_at ?? row!.checked_in_at) as string) : null,
        lastSeen,
        recent: recentIds.has(person.id),
        birthday: birthday !== null && birthday <= event.event_date,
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
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const supabase = createRouteHandlerClient()

  // Find the row, if there is one.
  let query = supabase.from("attendance").select("id, member_id, event_id, status, checked_in_at, attended_at")
  if (isUuid(body.attendanceId)) query = query.eq("id", body.attendanceId)
  else if (isUuid(body.eventId) && isUuid(body.memberId)) {
    query = query.eq("event_id", body.eventId).eq("member_id", body.memberId)
  } else {
    return NextResponse.json({ error: "Missing person or event." }, { status: 400 })
  }
  const { data: existing, error: readError } = await query.maybeSingle()
  if (readError) {
    console.error("mark read error:", readError.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }

  if (existing && came(existing as { status?: string | null })) {
    // Another leader got there first. Say when, so nobody "undoes" a mark
    // that was right.
    return NextResponse.json({
      ok: true,
      already: true,
      attendanceId: existing.id,
      attendedAt: existing.attended_at ?? existing.checked_in_at,
    })
  }

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("*")
    .eq("id", existing?.event_id ?? body.eventId)
    .maybeSingle()
  if (eventError) {
    console.error("mark event read error:", eventError.message)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
  if (!event) return NextResponse.json({ error: "That event no longer exists." }, { status: 404 })
  // Adding someone to last month's list says they were there last month, not today.
  const attendedAt = arrivalStamp(String(event.event_date), event.start_time as string | null | undefined, tappedAt(body.tappedAt))
  let saved: { id: string; member_id: string; event_id: string } | null = null

  if (existing) {
    const { data, error } = await supabase
      .from("attendance")
      .update({ status: "attended", attended_at: attendedAt })
      .eq("id", existing.id)
      .eq("status", "registered")
      .select("id, member_id, event_id")
      .maybeSingle()
    if (error) {
      console.error("mark update error:", error.message)
      return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
    }
    saved = data
  } else {
    if (!isUuid(body.memberId)) return NextResponse.json({ error: "That sign-up is no longer there." }, { status: 404 })
    if (event.registration_mode === "retreat") {
      return NextResponse.json(
        { error: "They haven't signed up for the retreat yet. Use Walk-in, so we have their guardian's number." },
        { status: 409 },
      )
    }
    const { data, error } = await supabase
      .from("attendance")
      .insert({ event_id: body.eventId, member_id: body.memberId, checked_in_at: attendedAt, attended_at: attendedAt })
      .select("id, member_id, event_id")
      .single()
    if (error?.code === "23503") return NextResponse.json({ error: "That person is no longer on file." }, { status: 404 })
    // 23505: they checked themselves in during the last second. That's fine.
    if (error && error.code !== "23505") {
      console.error("mark insert error:", error.message)
      return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
    }
    saved = data
  }

  if (!saved) {
    // Someone else marked them between our read and our write.
    const memberId = (existing?.member_id ?? body.memberId) as string
    const eventId = (existing?.event_id ?? body.eventId) as string
    const { data: row } = await supabase
      .from("attendance")
      .select("id, checked_in_at, attended_at")
      .eq("event_id", eventId)
      .eq("member_id", memberId)
      .maybeSingle()
    if (!row) return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 409 })
    return NextResponse.json({ ok: true, already: true, attendanceId: row.id, attendedAt: row.attended_at ?? row.checked_in_at })
  }

  const { member_id, event_id } = saved
  afterResponse(async () => {
    const { data: member } = await supabase
      .from("members")
      .select("first_name, last_name, email")
      .eq("id", member_id)
      .maybeSingle()
    if (member) await pushAttendanceToSheets(supabase, member, event_id, attendedAt)
  })

  return NextResponse.json({ ok: true, already: false, attendanceId: saved.id, attendedAt })
}

export async function DELETE(request: Request) {
  const guard = await requireRole("admin", "core")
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
  // Already gone, or already undone: that's what was asked for.
  if (!row) return NextResponse.json({ ok: true, state: "none" })
  if (!came(row as { status?: string | null })) return NextResponse.json({ ok: true, state: "registered" })
  if (attendedAt && new Date(attendedAt).getTime() !== new Date(row.attended_at ?? row.checked_in_at).getTime()) {
    return NextResponse.json({ error: "Another leader marked them after you did, so their mark was kept." }, { status: 409 })
  }

  const { data: event } = await supabase.from("events").select("registration_mode").eq("id", row.event_id).maybeSingle()

  // Were they on the list before they arrived? A row made by the mark itself has
  // the same time twice; one made by a sign-up or "Pupunta ako" is older.
  const signedUpFirst =
    event?.registration_mode === "retreat" ||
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
  return NextResponse.json({ ok: true, state: "registered" })
}
