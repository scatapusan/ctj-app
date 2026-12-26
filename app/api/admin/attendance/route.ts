import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { onRecord } from "@/lib/insights"
import { logAction } from "@/lib/leader-log"
import { manilaDay } from "@/lib/manila"
import { removePhotos } from "@/lib/photos"
import { createRouteHandlerClient } from "@/lib/supabase-server"

// Attendance records for one event (enriched with member name/email). Admin or
// core, with a recent PIN.
//
// Deliberately thin: name, email, category, status and whether a baby photo
// exists. The addresses, contact numbers and guardian details stay out of this
// list — they are fetched one registrant at a time by
// /api/admin/attendance/[id], so a whole event's PII is never sitting in the
// attendance table's client-side state.
export async function GET(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const eventId = new URL(request.url).searchParams.get("eventId")
  if (!eventId) return NextResponse.json({ records: [] })

  const supabase = createRouteHandlerClient()
  const [{ data: event, error: eventError }, { data: attendance, error }] = await Promise.all([
    supabase.from("events").select("event_date, registration_mode").eq("id", eventId).maybeSingle(),
    supabase
      .from("attendance")
      .select("id, checked_in_at, member_id, status, attended_at, category, is_core, baby_photo_url")
      .eq("event_id", eventId)
      .order("checked_in_at", { ascending: true }),
  ])

  if (error || eventError) {
    console.error("admin attendance error:", error ?? eventError)
    return NextResponse.json({ error: "Couldn't load this list. Please try again." }, { status: 500 })
  }

  let records: {
    id: string
    member_name: string
    nickname: string | null
    email: string
    checked_in_at: string
    status: string
    attended_at: string | null
    category: string | null
    is_core: boolean
    /** Whether a baby photo is on file. NOT the photo, and not a link to it —
     *  just enough for the list to show a marker and count the zip download. */
    has_baby_photo: boolean
  }[] = []
  const rows = (attendance ?? []).filter((row) => !event || onRecord(row as { status?: string }, event, manilaDay()))
  if (rows.length > 0) {
    const memberIds = Array.from(new Set(rows.map((a) => a.member_id)))
    const { data: members, error: memberError } = await supabase
      .from("members")
      .select("id, first_name, last_name, nickname, email")
      .in("id", memberIds)
    // A list of forty people all called "Unknown" is worse than an error.
    if (memberError) {
      console.error("admin attendance members error:", memberError)
      return NextResponse.json({ error: "Couldn't load this list. Please try again." }, { status: 500 })
    }
    const memberMap = new Map(
      (members ?? []).map((m) => [m.id, { name: `${m.first_name} ${m.last_name}`, nickname: m.nickname, email: m.email }]),
    )
    records = rows.map((a) => ({
      id: a.id,
      member_name: memberMap.get(a.member_id)?.name ?? "Unknown",
      nickname: memberMap.get(a.member_id)?.nickname ?? null,
      email: memberMap.get(a.member_id)?.email ?? "",
      checked_in_at: a.checked_in_at,
      // Defaults cover rows read before the matching migration is applied.
      status: (a as { status?: string }).status ?? "attended",
      attended_at: (a as { attended_at?: string | null }).attended_at ?? null,
      category: (a as { category?: string | null }).category ?? null,
      is_core: (a as { is_core?: boolean }).is_core === true,
      has_baby_photo: typeof a.baby_photo_url === "string" && a.baby_photo_url.length > 0,
    }))
  }

  return NextResponse.json({ records })
}

// Correct a registrant's category label (Youth / YA / Core) on ONE attendance
// row. Admin or core — this is registration data, not a privilege change, and
// with Core now self-selected on the form this is the correction path.
//   'youth' | 'ya' -> sets the age bracket and clears the Core label
//   'core'         -> sets the Core label, KEEPING the stored age bracket
// Never touches the members table (is_youth_ya_core stays the admin-only
// toggleCore action on /api/admin/members/[id]).
export async function PATCH(request: Request) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const id = typeof body.id === "string" ? body.id : ""
  const category = typeof body.category === "string" ? body.category : ""

  if (!id) return NextResponse.json({ error: "Who?" }, { status: 400 })
  if (!["youth", "ya", "core"].includes(category)) {
    return NextResponse.json({ error: "Pick Youth, YA or Core." }, { status: 400 })
  }

  const patch =
    category === "core" ? { is_core: true } : { category, is_core: false }

  const supabase = createRouteHandlerClient()
  const { data, error } = await supabase
    .from("attendance")
    .update(patch)
    .eq("id", id)
    .select("id, category, is_core")
    .maybeSingle()

  if (error) {
    console.error("admin attendance category error:", error)
    return NextResponse.json({ error: "That didn't go through. Please try again." }, { status: 500 })
  }
  if (!data) return NextResponse.json({ error: "They're already off this list." }, { status: 404 })

  return NextResponse.json({ ok: true, record: data })
}

// Cancel/remove ONE registration (pre-registered or attended). Admin only:
// this is irreversible and matches the member-delete precedent, whereas the
// category correction above is a label fix any core leader may make.
//
// The member record is untouched — only their registration for this event goes
// away, which also frees the (member_id, event_id) unique constraint so they
// can register again if they change their mind. Their baby photo is removed
// best-effort: they cancelled, so we should not keep their childhood photo.
export async function DELETE(request: Request) {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response

  const url = new URL(request.url)
  let id = url.searchParams.get("id") ?? ""
  if (!id) {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    id = typeof body.id === "string" ? body.id : ""
  }
  if (!id) return NextResponse.json({ error: "Who?" }, { status: 400 })

  const supabase = createRouteHandlerClient()

  const { data: row, error: readError } = await supabase
    .from("attendance")
    .select("id, event_id, member_id, baby_photo_url")
    .eq("id", id)
    .maybeSingle()
  if (readError) {
    console.error("admin attendance read error:", readError)
    return NextResponse.json({ error: "That didn't go through. Please try again." }, { status: 500 })
  }
  // Off the list already, by another admin or by a tap whose reply got lost. That's what was asked for.
  if (!row) return NextResponse.json({ ok: true })

  const { error } = await supabase.from("attendance").delete().eq("id", id)
  if (error) {
    console.error("admin attendance delete error:", error)
    return NextResponse.json({ error: "That didn't go through. Please try again." }, { status: 500 })
  }

  await removePhotos(supabase, [row.baby_photo_url as string | null])
  await logAction(guard.session, "cancel_registration", {
    subjectId: row.member_id as string,
    eventId: row.event_id as string,
  })
  return NextResponse.json({ ok: true })
}
