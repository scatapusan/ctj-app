import type { SupabaseClient } from "@supabase/supabase-js"
import type { LifelineRole } from "@/lib/api-types"
import { fetchAll } from "@/lib/fetch-all"
import { isMissing } from "@/lib/migrated"
import type { Member } from "@/lib/types"

/**
 * Who walks with whom, as the Google Sheet has it: full names, in the columns
 * where there was only what people typed. Server only.
 *
 * Not who hopes to disciple whom. Leaders share that sheet, and nobody is told
 * that someone hopes to disciple them.
 */
export type Walk = Record<"discipler" | "disciples" | "lifelineLeaders" | "lifelineCoLeaders" | "lifelineMembers", string>

export interface Walks {
  /** What goes in someone's row. Empty where nobody is connected. */
  of: (memberId: string) => Walk
  /** Everyone whose row may have this person's name in it. */
  around: (memberId: string) => string[]
}

type Named = Pick<Member, "id" | "first_name" | "middle_name" | "last_name">

/** 'Hannah C. Pascual' */
export function fullName({ first_name, middle_name, last_name }: Omit<Named, "id">): string {
  return `${first_name}${middle_name ? ` ${middle_name.charAt(0)}.` : ""} ${last_name}`
}

/** Nobody walks with anybody until the discipleship update has run. Only the open Lifelines count. */
export async function loadWalks(supabase: SupabaseClient): Promise<Walks> {
  const orNone = (error: { code?: string }) => {
    if (isMissing(error)) return []
    throw error
  }
  const [links, open, inLifelines, members] = await Promise.all([
    fetchAll<{ discipler_id: string; disciple_id: string }>((from, to) =>
      supabase.from("disciples").select("discipler_id, disciple_id").eq("kind", "disciple").order("id").range(from, to),
    ).catch(orNone),
    fetchAll<{ id: string }>((from, to) => supabase.from("lifelines").select("id").eq("is_active", true).order("id").range(from, to)).catch(orNone),
    fetchAll<{ lifeline_id: string; member_id: string; role: LifelineRole }>((from, to) =>
      supabase.from("lifeline_people").select("lifeline_id, member_id, role").order("lifeline_id").order("member_id").range(from, to),
    ).catch(orNone),
    fetchAll<Named>((from, to) => supabase.from("members").select("id, first_name, middle_name, last_name").order("id").range(from, to)),
  ])

  const nameOf = new Map(members.map((member) => [member.id, fullName(member)]))
  const names = (ids: string[]) => [...new Set(ids)].flatMap((id) => nameOf.get(id) ?? []).sort((a, b) => a.localeCompare(b)).join(", ")
  const lifelines = open.map(({ id }) => inLifelines.filter((one) => one.lifeline_id === id))
  const having = (lists: typeof lifelines, role: LifelineRole) => names(lists.flat().filter((one) => one.role === role).map((one) => one.member_id))
  const theirs = (memberId: string) => lifelines.filter((people) => people.some((one) => one.member_id === memberId))

  return {
    of(memberId) {
      const leading = theirs(memberId).filter((people) => people.some((one) => one.member_id === memberId && one.role !== "member"))
      return {
        discipler: names(links.filter((link) => link.disciple_id === memberId).map((link) => link.discipler_id)),
        disciples: names(links.filter((link) => link.discipler_id === memberId).map((link) => link.disciple_id)),
        lifelineLeaders: having(theirs(memberId), "leader"),
        lifelineCoLeaders: having(leading, "co_leader"),
        lifelineMembers: having(leading, "member"),
      }
    },
    around(memberId) {
      const linked = links.filter((link) => link.discipler_id === memberId || link.disciple_id === memberId)
      const ids = [...linked.flatMap((link) => [link.discipler_id, link.disciple_id]), ...theirs(memberId).flat().map((one) => one.member_id)]
      return [...new Set(ids)].filter((id) => id !== memberId)
    },
  }
}
