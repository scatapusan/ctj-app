import { describe, expect, it } from "vitest"
import { pairOf, writtenLifelines, writtenNames } from "@/components/admin/disciples/written-names"
import type { DisciplePerson } from "@/lib/api-types"
import { aLifeline, aPerson, everything } from "../helpers/disciples"

const wrote = (firstName: string, lastName: string, words: Partial<DisciplePerson["wrote"]>, more: Partial<DisciplePerson> = {}) =>
  aPerson(firstName, lastName, { ...more, wrote: { discipler: null, disciples: null, prospects: null, lifelineLeader: null, ...words } })

const HANNAH = aPerson("Hannah", "Pascual")
const PAOLO = aPerson("Paolo", "Marasigan", { nickname: "Pao" })
const JOSH = aPerson("Joshua", "Magno", { nickname: "Josh" })
const JOSH_R = aPerson("Josh", "Reyes")

/** 'kyla: Hannah (sure)', the way a leader would be asked. */
const asked = (names: ReturnType<typeof writtenNames>) =>
  names.map(({ writer, as, typed, people, sure }) => `${writer.memberId} wrote "${typed}" as their ${as}: ${people.map((one) => one.memberId).join(" or ") || "nobody"}${sure ? ", sure" : ""}`)

describe("names people wrote", () => {
  it("become questions, with what fits on file", () => {
    const people = [
      HANNAH, PAOLO, JOSH, JOSH_R,
      wrote("Kyla", "Evangelista", { discipler: "Ate Hannah" }),
      wrote("Eli", "Quiambao", { discipler: "kuya josh" }),
      wrote("Migs", "Ocampo", { disciples: "Pao\nKuya Nonoy" }),
      wrote("Bea", "Santiago", { prospects: "Kyla E., none" }),
    ]
    expect(asked(writtenNames(everything({ people })))).toEqual([
      'kyla wrote "Ate Hannah" as their discipler: hannah, sure',
      'eli wrote "kuya josh" as their discipler: joshua or josh',
      'migs wrote "Pao" as their disciple: paolo, sure',
      'migs wrote "Kuya Nonoy" as their disciple: nobody',
      'bea wrote "Kyla E." as their prospect: kyla, sure',
    ])
  })

  it("go once there's an answer, whoever it came from", () => {
    const people = [HANNAH, PAOLO, wrote("Kyla", "Evangelista", { discipler: "Hannah" }), wrote("Bea", "Santiago", { disciples: "Kyla", prospects: "Pao" })]
    expect(writtenNames(everything({ people }))).toHaveLength(3)
    // Paolo disciples Kyla after all, and Bea's hope is on file.
    const links = [
      { disciplerId: "paolo", discipleId: "kyla", kind: "disciple" as const },
      { disciplerId: "bea", discipleId: "paolo", kind: "prospect" as const },
    ]
    expect(writtenNames(everything({ people, links }))).toEqual([])
  })

  it("still ask about the other Josh when one of them has a discipler", () => {
    const people = [JOSH, JOSH_R, wrote("Bea", "Santiago", { disciples: "Josh" })]
    const links = [{ disciplerId: "paolo", discipleId: "joshua", kind: "disciple" as const }]
    expect(asked(writtenNames(everything({ people, links })))).toEqual(['bea wrote "Josh" as their disciple: josh'])
    // But not when it's hers.
    expect(writtenNames(everything({ people, links: [{ ...links[0], disciplerId: "bea" }] }))).toEqual([])
  })

  it("ask once when two people wrote the same thing", () => {
    const people = [wrote("Hannah", "Pascual", { disciples: "Kyla" }), wrote("Kyla", "Evangelista", { discipler: "Hannah Pascual" })]
    const names = writtenNames(everything({ people }))
    expect(names).toHaveLength(1)
    const { discipler, disciple } = pairOf(names[0], names[0].people[0])
    expect([discipler.memberId, disciple.memberId]).toEqual(["hannah", "kyla"])
  })

  it("find the first who fits when two names are in a box for one", () => {
    const people = [HANNAH, wrote("Kyla", "Evangelista", { discipler: "Kuya Nonoy / Ate Hannah" })]
    expect(asked(writtenNames(everything({ people })))).toEqual(['kyla wrote "Kuya Nonoy / Ate Hannah" as their discipler: hannah, sure'])
  })
})

describe("Lifelines people wrote about", () => {
  const people = [
    wrote("Paolo", "Marasigan", { lifelineLeader: "Paolo Marasigan" }),
    aPerson("Andrea", "Villanueva", { nickname: "Andi" }),
    ...["Kyla", "Eli", "Marco"].map((name) => wrote(name, "Cruz", { lifelineLeader: "kuya paolo" })),
    wrote("Sofia", "Manalo", { lifelineLeader: "Ate Andi" }),
    wrote("Denise", "Aguinaldo", { lifelineLeader: "Kuya Nonoy" }),
  ]

  it("are put together by who leads them", () => {
    const yaLifeline = aLifeline("ya", [["andrea", "leader"]])
    const closed = aLifeline("old", [["paolo", "leader"]], { active: false })
    const groups = writtenLifelines(writtenNames(everything({ people })), [yaLifeline, closed])
    expect(groups.map(({ leader, people, leading }) => [leader.memberId, people.map((one) => one.memberId), leading.map((one) => one.id)])).toEqual([
      ["paolo", ["kyla", "eli", "marco"], []],
      ["andrea", ["sofia"], ["ya"]],
    ])
  })

  it("mean the Josh who leads one, when there are two", () => {
    const eli = wrote("Eli", "Quiambao", { lifelineLeader: "kuya josh" })
    const both = [JOSH, JOSH_R, eli]
    expect(asked(writtenNames(everything({ people: both })))).toEqual(['eli wrote "kuya josh" as their lifeline leader: joshua or josh'])
    const helps = aLifeline("concepcion", [["joshua", "co_leader"], ["josh", "member"]])
    expect(asked(writtenNames(everything({ people: both, lifelines: [helps] })))).toEqual(['eli wrote "kuya josh" as their lifeline leader: joshua, sure'])
  })

  it("go once people are in one, whichever it is", () => {
    const concepcion = aLifeline("concepcion", [["paolo", "leader"], ["kyla", "member"], ["eli", "member"]])
    const parang = aLifeline("parang", [["marco", "member"]])
    const names = writtenNames(everything({ people, lifelines: [concepcion, parang] }))
    expect(asked(names)).toEqual(['sofia wrote "Ate Andi" as their lifeline leader: andrea, sure', 'denise wrote "Kuya Nonoy" as their lifeline leader: nobody'])
    // One that closed is no answer.
    expect(writtenNames(everything({ people, lifelines: [{ ...concepcion, active: false }] }))).toHaveLength(6)
  })
})
