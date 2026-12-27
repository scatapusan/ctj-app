import type { AdminSession } from "@/lib/admin-session"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isMissing } from "@/lib/migrated"

export type LoggedAction =
  | "export_event"
  | "export_person"
  | "export_photos"
  | "delete_photos"
  | "sync_sheet"
  | "delete_member"
  | "delete_event"
  | "delete_lesson"
  | "delete_prayer"
  | "delete_prayers"
  | "cancel_registration"
  | "grant_admin"
  | "remove_admin"
  | "grant_core"
  | "remove_core"
  | "reset_pin"
  | "new_pin"
  | "change_email"
  | "invite_leader"

/**
 * Note who downloaded, deleted or changed access. Never blocks the action: a
 * leader mid-event must not be stopped because the log is unavailable.
 */
export async function logAction(
  session: AdminSession,
  action: LoggedAction,
  target: { subjectId?: string; eventId?: string } = {},
): Promise<void> {
  try {
    const { error } = await createRouteHandlerClient().from("leader_log").insert({
      leader_id: session.memberId,
      leader_name: session.email,
      action,
      subject_id: target.subjectId ?? null,
      event_id: target.eventId ?? null,
    })
    if (error && !isMissing(error)) console.error("leader log error:", error.message)
  } catch (error) {
    console.error("leader log failed:", error)
  }
}
