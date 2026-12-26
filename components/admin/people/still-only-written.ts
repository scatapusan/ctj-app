import type { Member } from "@/lib/types"
import type { PersonDiscipling } from "@/lib/api-types"
import { splitNames } from "@/lib/name-match"

type Connected = Pick<PersonDiscipling, "discipler" | "disciples" | "hopesFor" | "lifelines">

/**
 * What someone typed on their profile about all this, for as long as it isn't
 * connected to anyone on file. After that the real thing says it better.
 */
export function stillOnlyWritten(
  member: Pick<Member, "discipler_name" | "lifeline_leader" | "lifeline_co_leaders" | "lifeline_members" | "disciples" | "prospect_disciples">,
  { discipler, disciples, hopesFor, lifelines }: Connected,
) {
  const inOne = lifelines.some((lifeline) => lifeline.active)
  const theyLead = lifelines.some((lifeline) => lifeline.active && lifeline.role !== "member")
  // Four names typed and three connected still leaves one to find. "None" and "wala pa po" leave nobody.
  const names = (text: string | null | undefined, found: number) => (splitNames(text ?? "").length > found ? text!.trim() : null)
  const typed = (text: string | null | undefined, connected: boolean) => (connected ? null : names(text, 0))
  return {
    discipler: typed(member.discipler_name, discipler !== null),
    lifelineLeader: typed(member.lifeline_leader, inOne),
    coLeaders: typed(member.lifeline_co_leaders, theyLead),
    lifelineMembers: typed(member.lifeline_members, theyLead),
    disciples: names(member.disciples, disciples.length),
    hopesFor: names(member.prospect_disciples, hopesFor.length),
  }
}
