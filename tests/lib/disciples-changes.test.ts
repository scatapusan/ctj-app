import { describe, expect, it } from "vitest"
import { disciplerOf, lifelinesOf, walkingWith, withLifeline, withLinks, withMeeting, withMeetingUndone, withoutMeeting } from "@/components/admin/disciples/changes"
import { aLifeline, aMeeting, aPerson, everything } from "../helpers/disciples"

const friday = aMeeting("friday", "2026-12-25", ["paolo", "josh", "gab"], { lifelineId: "concepcion", studyId: "the-way" })
const alone = aMeeting("alone", "2026-12-20", ["josh"], { studyId: "coming-home" })
const before = everything({
  people: [
    aPerson("Paolo", "Marasigan"),
    aPerson("Josh", "Magno", { lastMet: friday, lastOneOnOne: alone, covered: ["the-way", "coming-home"] }),
    aPerson("Gab", "Lazaro", { lastMet: friday, covered: ["the-way"] }),
  ],
  links: [
    { disciplerId: "paolo", discipleId: "josh", kind: "disciple" },
    { disciplerId: "paolo", discipleId: "gab", kind: "prospect" },
  ],
  lifelines: [aLifeline("concepcion", [["paolo", "leader"], ["josh", "co_leader"], ["gab", "member"]], { met: [friday] }), aLifeline("old", [["paolo", "leader"]], { active: false })],
})
const josh = (data: typeof before) => data.people.find((one) => one.memberId === "josh")!

describe("we met", () => {
  const today = aMeeting("today", "2026-12-26", ["josh"], { studyId: "who-is-this-man" })

  it("one on one shows on their card, and not on the Lifeline", () => {
    const after = withMeeting(today)(before)
    expect(josh(after)).toMatchObject({ lastMet: today, lastOneOnOne: today, covered: ["who-is-this-man", "the-way", "coming-home"] })
    expect(after.lifelines).toEqual(before.lifelines)
    expect(withMeetingUndone(before, today, null)(after)).toEqual(before)
  })

  it("at a Lifeline shows on everyone who was there, and on nobody else", () => {
    const tonight = { ...today, lifelineId: "concepcion", people: ["paolo", "josh"] }
    const after = withMeeting(tonight)(before)
    expect(after.lifelines[0].met.map((one) => one.id)).toEqual(["today", "friday"])
    // It was the Lifeline, so how long since the two of them met stays as it was.
    expect(josh(after)).toMatchObject({ lastMet: tonight, lastOneOnOne: alone })
    expect(after.people.find((one) => one.memberId === "gab")!.lastMet).toBe(friday)
    expect(withMeetingUndone(before, tonight, null)(after)).toEqual(before)
  })

  it("last week doesn't hide that they met yesterday", () => {
    expect(josh(withMeeting({ ...today, day: "2026-12-19" })(before))).toMatchObject({ lastMet: friday, lastOneOnOne: alone })
  })

  it("can be put right: whoever wasn't there after all goes back to the time before", () => {
    const after = withMeeting({ ...friday, people: ["paolo", "gab"] })(before)
    expect(after.lifelines[0].met).toHaveLength(1)
    expect(josh(after).lastMet).toBe(alone)
    expect(josh(withoutMeeting("friday")(before)).lastMet).toBe(alone)
    expect(withoutMeeting("friday")(before).lifelines[0].met).toEqual([])
  })
})

describe("who walks with whom", () => {
  it("is one discipler each, and as many hopes as there are", () => {
    expect(disciplerOf(before, "josh")!.memberId).toBe("paolo")
    expect(disciplerOf(before, "gab")).toBeNull()
    expect(walkingWith(before, "paolo").map((one) => one.memberId)).toEqual(["josh"])
    expect(walkingWith(before, "paolo", "prospect").map((one) => one.memberId)).toEqual(["gab"])
    const after = withLinks("gab", [{ disciplerId: "paolo", discipleId: "gab", kind: "disciple" }])(before)
    expect(walkingWith(after, "paolo").map((one) => one.memberId)).toEqual(["josh", "gab"])
    expect(walkingWith(after, "paolo", "prospect")).toEqual([])
  })
})

describe("a Lifeline", () => {
  it("takes someone in, lets someone go and gives someone another role", () => {
    const { people } = withLifeline("concepcion", { join: [{ memberId: "gab", role: "co_leader" }, { memberId: "bea", role: "member" }], leave: ["josh"] })(before).lifelines[0]
    expect(people).toEqual([{ memberId: "paolo", role: "leader" }, { memberId: "gab", role: "co_leader" }, { memberId: "bea", role: "member" }])
  })

  it("isn't theirs any more once it has closed, and leading isn't only being in it", () => {
    expect(lifelinesOf(before.lifelines, "paolo").map((one) => one.id)).toEqual(["concepcion"])
    expect(lifelinesOf(before.lifelines, "gab", { leading: true })).toEqual([])
    expect(lifelinesOf(before.lifelines, "josh", { leading: true })).toHaveLength(1)
  })
})
