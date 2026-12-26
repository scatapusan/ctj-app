import { describe, expect, it } from "vitest"
import { stillOnlyWritten } from "@/components/admin/people/still-only-written"

const wrote = {
  discipler_name: " Kuya Pao ", lifeline_leader: "Ate Bea", lifeline_co_leaders: "Josh", lifeline_members: "Eli, Gab",
  disciples: "Carl D.\nRaf\nKuya Nonoy", prospect_disciples: "  ",
}
const person = (memberId: string) => ({ memberId, name: memberId })
const nobody = { discipler: null, disciples: [], hopesFor: [], lifelines: [] }
const lifeline = (role: "leader" | "co_leader" | "member", active = true) => ({ id: "l", name: "Parang Lifeline", role, active })

describe("what someone typed about who walks with them", () => {
  it("is shown for as long as it's all there is", () => {
    expect(stillOnlyWritten(wrote, nobody)).toEqual({
      discipler: "Kuya Pao", lifelineLeader: "Ate Bea", coLeaders: "Josh", lifelineMembers: "Eli, Gab", disciples: "Carl D.\nRaf\nKuya Nonoy", hopesFor: null,
    })
  })

  it("goes once the real thing is there, each for itself", () => {
    expect(stillOnlyWritten(wrote, { ...nobody, discipler: person("paolo") }).discipler).toBeNull()
    // In a Lifeline says who leads it. Who's in the one they lead themselves is still only written.
    expect(stillOnlyWritten(wrote, { ...nobody, lifelines: [lifeline("member")] })).toMatchObject({ lifelineLeader: null, coLeaders: "Josh", lifelineMembers: "Eli, Gab" })
    expect(stillOnlyWritten(wrote, { ...nobody, lifelines: [lifeline("co_leader")] })).toMatchObject({ lifelineLeader: null, coLeaders: null, lifelineMembers: null })
    // A Lifeline that closed is no answer.
    expect(stillOnlyWritten(wrote, { ...nobody, lifelines: [lifeline("leader", false)] })).toMatchObject({ lifelineLeader: "Ate Bea", lifelineMembers: "Eli, Gab" })
  })

  it("stays while one of the names is still to be found", () => {
    expect(stillOnlyWritten(wrote, { ...nobody, disciples: [person("carl"), person("raf")] }).disciples).toContain("Kuya Nonoy")
    expect(stillOnlyWritten(wrote, { ...nobody, disciples: [person("carl"), person("raf"), person("nonoy")] }).disciples).toBeNull()
  })
})
