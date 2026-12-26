import type { SupabaseClient } from "@supabase/supabase-js"
import type { PeopleChanges } from "@/lib/lifeline-input"

/** Save who came in, who has another role, and who left. New ones first: if the second half fails, nobody has been lost. */
export async function savePeople(
  supabase: SupabaseClient,
  lifelineId: string,
  { join, leave }: PeopleChanges,
): Promise<{ error: string; status: number } | null> {
  if (join.length > 0) {
    const { error } = await supabase
      .from("lifeline_people")
      .upsert(join.map(({ memberId, role }) => ({ lifeline_id: lifelineId, member_id: memberId, role })), { onConflict: "lifeline_id,member_id" })
    if (error?.code === "23503") return { error: "Someone on the list is no longer on file. Close this and open it again.", status: 409 }
    if (error) return failed(error.message)
  }
  if (leave.length > 0) {
    const { error } = await supabase.from("lifeline_people").delete().eq("lifeline_id", lifelineId).in("member_id", leave)
    if (error) return failed(error.message)
  }
  return null
}

function failed(message: string) {
  console.error("lifeline people error:", message)
  return { error: "Couldn't save who's in it. Please try again.", status: 500 }
}
