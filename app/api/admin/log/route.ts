import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import type { LogEntry, LogResponse } from "@/lib/api-types"
import { isMissing } from "@/lib/migrated"
import { createRouteHandlerClient } from "@/lib/supabase-server"

interface LogRow {
  id: string
  leader_id: string | null
  leader_name: string
  action: LogEntry["action"]
  subject_id: string | null
  event_id: string | null
  created_at: string
}

/**
 * What leaders downloaded, deleted, or changed about who has access. Admin,
 * with a recent PIN. The last hundred, newest first.
 */
export async function GET() {
  const guard = await requireFreshPin("admin")
  if (!guard.ok) return guard.response

  const supabase = createRouteHandlerClient()
  const { data, error } = await supabase
    .from("leader_log")
    .select("id, leader_id, leader_name, action, subject_id, event_id, created_at")
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<LogRow[]>()
  if (isMissing(error)) return NextResponse.json({ enabled: false, entries: [] } satisfies LogResponse)
  if (error) {
    console.error("log read error:", error.message)
    return NextResponse.json({ error: "Couldn't load the log. Please try again." }, { status: 500 })
  }

  const rows = data ?? []
  const people = [...new Set(rows.flatMap((row) => [row.leader_id, row.subject_id]).filter((id) => id !== null))]
  const events = [...new Set(rows.map((row) => row.event_id).filter((id) => id !== null))]
  const [{ data: members }, { data: named }] = await Promise.all([
    supabase.from("members").select("id, first_name, last_name").in("id", people),
    supabase.from("events").select("id, name").in("id", events),
  ])
  const nameOf = new Map((members ?? []).map((member) => [member.id as string, `${member.first_name} ${member.last_name}`.trim()]))
  const eventOf = new Map((named ?? []).map((event) => [event.id as string, event.name as string]))

  const response: LogResponse = {
    enabled: true,
    entries: rows.map((row) => ({
      id: row.id,
      at: row.created_at,
      by: (row.leader_id && nameOf.get(row.leader_id)) || row.leader_name,
      action: row.action,
      // Null when it's gone, which for "deleted" is the point.
      person: row.subject_id ? (nameOf.get(row.subject_id) ?? null) : null,
      event: row.event_id ? (eventOf.get(row.event_id) ?? null) : null,
    })),
  }
  return NextResponse.json(response, { headers: { "Cache-Control": "no-store, private" } })
}
