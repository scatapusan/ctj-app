import { pinMark, type AdminRole, type AdminSession } from "@/lib/admin-session"
import { createRouteHandlerClient } from "@/lib/supabase-server"

export type LeaderCheck =
  | { status: "ok"; session: AdminSession }
  /** Signed in once, but no longer a leader, or the PIN has changed since. */
  | { status: "ended" }
  /** The database didn't answer. Not the leader's fault, so don't say "expired". */
  | { status: "unavailable" }

/**
 * Is the person holding this cookie still a leader, right now?
 *
 * The cookie is signed and lasts 14 days, and used to be believed on its own.
 * "Remove core access" said they could no longer sign in, which was true and
 * beside the point: they were already signed in, and kept reading members'
 * addresses for up to two weeks. The role now comes from the database on every
 * request, so taking access away takes it away.
 */
export async function confirmLeader(session: AdminSession): Promise<LeaderCheck> {
  const supabase = createRouteHandlerClient()
  const { data: member, error } = await supabase
    .from("members")
    .select("id, email, is_admin, is_youth_ya_core, pin")
    .eq("id", session.memberId)
    .maybeSingle()

  if (error) {
    console.error("leader check error:", error.message)
    return { status: "unavailable" }
  }
  if (!member) return { status: "ended" }

  const role: AdminRole | null = member.is_admin ? "admin" : member.is_youth_ya_core ? "core" : null
  if (!role) return { status: "ended" }
  if (session.pinMark !== pinMark(member.id as string, member.pin as string)) return { status: "ended" }

  return { status: "ok", session: { ...session, email: member.email as string, role } }
}
