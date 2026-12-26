import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { requireRole } from "@/lib/admin-auth"
import { afterResponse } from "@/lib/after-response"
import { pushWalksToSheets } from "@/lib/attend-sheets"
import { retyped, type NameBox } from "@/lib/name-match"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { cleanMemberInput, isUuid } from "@/lib/validate"

interface TypedName {
  /** Whose profile it's on. */
  memberId: string
  box: NameBox
  /** Just as they typed it. */
  name: string
}

const COLUMNS = { discipler: "discipler_name", disciples: "disciples", prospects: "prospect_disciples", lifelineLeader: "lifeline_leader" } as const
const MANY = 200

const isTypedName = (one: Partial<TypedName> | null): one is TypedName =>
  isUuid(one?.memberId) && typeof one.name === "string" && one.name !== "" && Object.hasOwn(COLUMNS, String(one.box))

/**
 * "Nobody", or "Not anymore": names come off the profiles they were typed on, so
 * that they stop asking every leader who it is. `there` puts them back, for Undo.
 * Sent again, it changes nothing more.
 *
 * PATCH { names: [{ memberId, box, name }], there }
 */
export async function PATCH(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response
  const { names, there } = (await request.json().catch(() => ({}))) as { names?: unknown; there?: unknown }
  if (!Array.isArray(names) || names.length === 0 || names.length > MANY || !names.every(isTypedName) || typeof there !== "boolean") {
    return NextResponse.json({ error: "Couldn't save that." }, { status: 400 })
  }

  const supabase = createRouteHandlerClient()
  try {
    // One by one: two of them can be on the same list.
    for (const name of names) await write(supabase, name, there)
    afterResponse(() => pushWalksToSheets(names.map(({ memberId }) => memberId)))
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error("typed name error:", error)
    return NextResponse.json({ error: "Couldn't save that. Please try again." }, { status: 500 })
  }
}

async function write(supabase: SupabaseClient, { memberId, box, name }: TypedName, there: boolean) {
  const column = COLUMNS[box]
  const { data: profile, error } = await supabase
    .from("members")
    .select("discipler_name, disciples, prospect_disciples, lifeline_leader, updated_at")
    .eq("id", memberId)
    .maybeSingle()
  if (error) throw new Error(error.message)
  // Deleted in the meantime.
  if (!profile) return
  const text = profile[column] as string | null
  const next = retyped(box, text, name, there)
  if (next === text) return
  const { values, problem } = cleanMemberInput({ [column]: next }, [column])
  if (problem) throw new Error(problem)
  // Not `updated_at`: that's when their own details changed (see /api/admin/members/[id]). It's
  // only looked at, so that what they save on their profile in this very moment is kept.
  const saved = await supabase.from("members").update(values).eq("id", memberId).eq("updated_at", profile.updated_at)
  if (saved.error) throw new Error(saved.error.message)
}
