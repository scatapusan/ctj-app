import type { SupabaseClient } from "@supabase/supabase-js"
import type { AdminSession } from "@/lib/admin-session"
import { NEEDS_UPDATE } from "@/lib/discipling"
import { isMissing } from "@/lib/migrated"

/**
 * Whether this leader may change a meeting that's already recorded: whoever
 * recorded or led it, or an admin. Null means yes. 404 means there's none yet.
 */
export async function mayChange(
  supabase: SupabaseClient,
  meetupId: string,
  { memberId, role }: Pick<AdminSession, "memberId" | "role">,
): Promise<{ error: string; status: number } | null> {
  const { data, error } = await supabase.from("meetups").select("created_by, led_by").eq("id", meetupId).maybeSingle()
  if (isMissing(error)) return { error: NEEDS_UPDATE, status: 409 }
  if (error) throw new Error(error.message)
  if (!data) return { error: "That meeting was already removed.", status: 404 }
  if (role === "admin" || data.created_by === memberId || data.led_by === memberId) return null
  return { error: "Only the leader who recorded this, or an admin, can change it.", status: 403 }
}
