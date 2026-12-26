import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { fetchAll } from "@/lib/fetch-all"
import { exportAllToSheet, isSheetsConfigured } from "@/lib/google-sheets"
import { came } from "@/lib/insights"
import { logAction } from "@/lib/leader-log"
import { loadWalks, type Walks } from "@/lib/sheet-walks"
import { MEMBER_COLUMNS } from "@/lib/supabase"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import type { Member } from "@/lib/types"

interface CheckIn {
  id: string
  member_id: string
  event_id: string
  status: string | null
  checked_in_at: string
  attended_at: string | null
}

/**
 * Rebuild the ministry's Google Sheet from the database. Admin, with a recent PIN.
 *
 * Everything is read and checked before the sheet is touched, so a read that
 * failed halfway is never written over the church's copy and called done.
 *
 * Only people who came are listed, at the time they came. Someone who signed up
 * and was never marked didn't come, as far as anyone knows.
 */
export async function POST() {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response
  if (!isSheetsConfigured()) {
    return NextResponse.json({ error: "No Google Sheet is connected to this server." }, { status: 409 })
  }

  const supabase = createRouteHandlerClient()
  let members: Member[]
  let records: { memberName: string; email: string; eventName: string; checkedInAt: string }[]
  let walks: Walks
  try {
    const [people, checkIns, { data: events, error: eventsError }, connected] = await Promise.all([
      fetchAll<Member>((from, to) =>
        supabase.from("members").select(MEMBER_COLUMNS).order("last_name").order("id").range(from, to).returns<Member[]>(),
      ),
      fetchAll<CheckIn>((from, to) =>
        supabase
          .from("attendance")
          .select("id, member_id, event_id, status, checked_in_at, attended_at")
          .order("id")
          .range(from, to)
          .returns<CheckIn[]>(),
      ),
      supabase.from("events").select("id, name"),
      loadWalks(supabase),
    ])
    if (eventsError) throw new Error(eventsError.message)

    members = people
    walks = connected
    const memberById = new Map(people.map((member) => [member.id, member]))
    const eventName = new Map((events ?? []).map((event) => [event.id as string, event.name as string]))
    records = checkIns
      .filter(came)
      .map((row) => {
        const member = memberById.get(row.member_id)
        return {
          memberName: member ? `${member.first_name} ${member.last_name}` : "",
          email: member?.email ?? "",
          eventName: eventName.get(row.event_id) ?? "",
          checkedInAt: row.attended_at ?? row.checked_in_at,
        }
      })
      .sort((a, b) => a.checkedInAt.localeCompare(b.checkedInAt))
  } catch (error) {
    console.error("sheet sync read error:", error)
    return NextResponse.json({ error: "Couldn't read everything, so the sheet was left as it was." }, { status: 500 })
  }

  try {
    const exported = await exportAllToSheet(members, records, walks.of)
    await logAction(guard.session, "sync_sheet")
    return NextResponse.json({ ok: true, exported })
  } catch (error) {
    console.error("sheet sync write error:", error)
    return NextResponse.json({ error: "Google didn't accept the update. Please try again." }, { status: 502 })
  }
}
