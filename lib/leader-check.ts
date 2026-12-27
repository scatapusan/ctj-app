import type { SupabaseClient } from "@supabase/supabase-js"
import { nowSeconds, pinMark, writeSession, type AdminRole, type AdminSession } from "@/lib/admin-session"
import { rememberHere } from "@/lib/known-browser"
import { createRouteHandlerClient } from "@/lib/supabase-server"

export type LeaderCheck =
  | { status: "ok"; session: AdminSession }
  /** Signed in once, but no longer a leader, or their PIN or email has changed since. */
  | { status: "ended" }
  /** The database didn't answer. Not the leader's fault, so don't say "expired". */
  | { status: "unavailable" }

const COLUMNS = "id, email, is_admin, is_youth_ya_core, pin"

interface Row {
  id: string
  email: string
  is_admin: boolean
  is_youth_ya_core: boolean
  pin: string
}

const roleOf = (member: Row): AdminRole | null => (member.is_admin ? "admin" : member.is_youth_ya_core ? "core" : null)

/**
 * Is the person holding this cookie still a leader, right now?
 *
 * The cookie is signed and lasts 100 days, but it only knows who someone was
 * when they signed in. Their role comes from the database on every request, so
 * that taking access away takes it away at once, on every phone.
 */
export async function confirmLeader(session: AdminSession): Promise<LeaderCheck> {
  const supabase = createRouteHandlerClient()
  const { data: member, error } = await supabase.from("members").select(COLUMNS).eq("id", session.memberId).maybeSingle<Row>()

  if (error) {
    console.error("leader check error:", error.message)
    return { status: "unavailable" }
  }
  if (!member) return { status: "ended" }

  const role = roleOf(member)
  if (!role) return { status: "ended" }
  if (session.pinMark !== pinMark(member.id, member.pin)) return { status: "ended" }
  // Codes went to the old address. Whoever still opens that inbox is out as well.
  if (session.email !== member.email) return { status: "ended" }

  return { status: "ok", session: { ...session, role } }
}

export interface Leader {
  id: string
  email: string
  role: AdminRole
  /** As it's stored. */
  pin: string
}

/** The leader with this email. Null for a member and for nobody alike. Throws when the database doesn't answer. */
export async function leaderWithEmail(supabase: SupabaseClient, email: string): Promise<Leader | null> {
  const { data: member, error } = await supabase.from("members").select(COLUMNS).eq("email", email).maybeSingle<Row>()
  if (error) throw new Error(error.message)
  const role = member && roleOf(member)
  return role ? { id: member.id, email: member.email, role, pin: member.pin } : null
}

/** Sign this leader in, on this browser. Whoever has just typed a code from their email needs no PIN for a while either. */
export async function signIn({ id, email, role, pin }: Leader, by: "pin" | "code"): Promise<void> {
  const now = nowSeconds()
  await writeSession({ memberId: id, email, role, pinAt: now, ...(by === "code" && { codeAt: now }), pinMark: pinMark(id, pin) })
  await rememberHere(email)
}
