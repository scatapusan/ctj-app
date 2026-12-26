import { describe, expect, it } from "vitest"
import { hopesToShow, matchName, retyped, splitNames } from "@/lib/name-match"

const person = (firstName: string, lastName: string, nickname: string | null = null) => ({ firstName, lastName, nickname })
const HANNAH = person("Hannah", "Pascual")
const PAOLO = person("Paolo", "Marasigan", "Pao")
const PEOPLE = [
  HANNAH,
  person("Hanna", "Quinto"),
  PAOLO,
  person("Andrea", "Villanueva", "Andi"),
  person("Mary Grace", "Dela Cruz", "Gracie"),
  person("Grace", "Atienza"),
  person("Joshua", "Magno", "Josh"),
  person("Joshua", "Reyes", "Josh"),
  person("Beatriz", "Santiago", "Bea"),
]
const found = (typed: string) => {
  const { people, sure } = matchName(typed, PEOPLE)
  return [people.map((one) => `${one.firstName} ${one.lastName}`)[0] ?? null, sure]
}

describe("who someone meant", () => {
  it("reads names the way people type them", () => {
    for (const [typed, meant] of [
      ["Paolo Marasigan", "Paolo Marasigan"],
      ["paolo marasigan ", "Paolo Marasigan"],
      ["Kuya Pao", "Paolo Marasigan"],
      ["Ate/Kuya Andrea", "Andrea Villanueva"],
      ["Ptr. Andi Villanueva", "Andrea Villanueva"],
      ["Hannah P.", "Hannah Pascual"],
      ["hannah pascaul", "Hannah Pascual"],
      ["Ate Bea", "Beatriz Santiago"],
      ["Bea Santiago", "Beatriz Santiago"],
      ["Mary Grace Dela Cruz", "Mary Grace Dela Cruz"],
      ["Grace Atienza", "Grace Atienza"],
      ["Joshua Magno", "Joshua Magno"],
      ["Josh R", "Joshua Reyes"],
    ] as const) {
      expect(found(typed), typed).toEqual([meant, true])
    }
  })

  it("looks past what people put around a name, when it fits nobody as it is", () => {
    for (const typed of [
      "Bea Santiago (core)", "Ate Bea Santiago - Concepcion", "Bea Santiago– Concepcion Uno", "si ate Bea po", "Si Bea Santiago po.", "Bea S. (sa Parang", "[Ate] Bea Santiago yet",
    ]) {
      expect(found(typed), typed).toEqual(["Beatriz Santiago", true])
    }
    // Only when it has to. These are somebody's real name.
    const people = [person("Kay", "Garcia-Uy"), person("Anna", "Garcia"), person("Bea", "Po"), person("Bea", "Santos")]
    const who = (typed: string) => matchName(typed, people).people.map((one) => `${one.firstName} ${one.lastName}`)
    expect(who("Kay Garcia-Uy")).toEqual(["Kay Garcia-Uy"])
    expect(who("Bea Po")).toEqual(["Bea Po"])
    // Still nobody rather than the wrong one.
    expect(matchName("Paolo Reyes (YA) po", PEOPLE).people).toEqual([])
    expect(matchName("(core)", PEOPLE).people).toEqual([])
  })

  it("isn't sure when two people fit", () => {
    expect(matchName("Josh", PEOPLE)).toMatchObject({ sure: false })
    expect(matchName("Josh", PEOPLE).people.map((one) => one.lastName).sort()).toEqual(["Magno", "Reyes"])
  })

  it("finds nobody rather than the wrong one", () => {
    for (const typed of ["Kuya Nonoy", "Paolo Reyes", "Hannah Santos", "Ate", "", "J"]) expect(found(typed)[1], typed).toBe(false)
    expect(matchName("Paolo Reyes", PEOPLE).people).toEqual([])
  })
})

describe("a list of names", () => {
  it("comes apart however it was typed", () => {
    expect(splitNames("Anna, Bea\nCarl")).toEqual(["Anna", "Bea", "Carl"])
    expect(splitNames("1. Anna Cruz 2. Bea Santos\n3) Carl")).toEqual(["Anna Cruz", "Bea Santos", "Carl"])
    expect(splitNames("Juan at Pedro and Maria & Ana")).toEqual(["Juan", "Pedro", "Maria", "Ana"])
    expect(splitNames("- Niña\n- Señor")).toEqual(["Niña", "Señor"])
    for (const none of ["", "N/A", "none", "Wala pa", "-", "wala"]) expect(splitNames(none), none).toEqual([])
  })

  it("knows all the ways to say that there's nobody, and doesn't take a name for one", () => {
    for (const none of [
      "None yet", "none po", "N/A po", "n.a.", "NA", "no", "wala po", "Wala pa po", "wala pa po sa ngayon", "Not yet", "not yet po.", "No one yet", "Nobody", "di pa po", "hindi pa", "No discipler yet", "(none)",
    ]) {
      expect(splitNames(none), none).toEqual([])
    }
    expect(splitNames("Noel, Nonie Cruz\nNa-eun Kim\nWalter\nDina, Nona, Jun Abad")).toEqual(["Noel", "Nonie Cruz", "Na-eun Kim", "Walter", "Dina", "Nona", "Jun Abad"])
    expect(splitNames("Kyla E., none")).toEqual(["Kyla E."])
  })
})

describe("who somebody hopes to disciple, for a leader to read", () => {
  const show = (text: string | null, reader = PAOLO, everyone = PEOPLE) => hopesToShow(text, reader, everyone)

  it("leaves out whatever could be the reader's own name, and no one else's", () => {
    expect(show("Aly, Den Aguinaldo, Paolo")).toBe("Aly\nDen Aguinaldo")
    for (const him of ["Paolo", "kuya pao", "Pao M.", "Paolo Marasigan (core)", "si Pao po", "paolo marasgian", "my cousin Paolo", "Kuya Marasigan", "P. Marasigan", "Paolo from Concepcion", "Ian (kuya ni Paolo)"]) {
      expect(show(`Aly, ${him}`), him).toBe("Aly")
      expect(show(`Aly, ${him}`, HANNAH), him).toContain(him)
    }
  })

  it("is no list when nothing is left of it", () => {
    for (const text of ["Paolo", "Pao\nPaolo M.", "none", "wala pa po", "", null]) expect(show(text), String(text)).toBeNull()
  })

  it("leaves it out for everyone it could be", () => {
    const [magno, reyes] = PEOPLE.filter((one) => one.firstName === "Joshua")
    expect([show("Josh", magno), show("Josh", reyes), show("Josh")]).toEqual([null, null, "Josh"])
    expect([show("Joshua Reyes", magno), show("Joshua Reyes", reyes)]).toEqual(["Joshua Reyes", null])
    // Another Paolo, as long as he's on file. If he isn't, it may be a slip about this one.
    expect(show("Paolo Reyes")).toBeNull()
    expect(show("Paolo Reyes", PAOLO, [...PEOPLE, person("Paolo", "Reyes")])).toBe("Paolo Reyes")
  })
})

describe("a name that comes off a profile", () => {
  it("leaves the rest of a list as it is, and goes back on it once", () => {
    const list = "Carl D.\nRaf Buenaventura, Kuya Nonoy"
    const without = retyped("disciples", list, "Raf Buenaventura", false)
    expect(without).toBe("Carl D.\nKuya Nonoy")
    // Sent again after a lost reply, either way.
    expect(retyped("disciples", without, "Raf Buenaventura", false)).toBe(without)
    const back = retyped("disciples", without, "Raf Buenaventura", true)
    expect(splitNames(back!).sort()).toEqual(splitNames(list).sort())
    expect(retyped("disciples", back, "Raf Buenaventura", true)).toBe(back)
    expect(retyped("prospects", "Aly", "Aly", false)).toBeNull()
    expect(retyped("prospects", null, "Aly", true)).toBe("Aly")
  })

  it("empties a box for one name, unless they've written another since", () => {
    expect(retyped("discipler", " mama ko ", "mama ko", false)).toBeNull()
    expect(retyped("discipler", null, "mama ko", true)).toBe("mama ko")
    for (const there of [true, false]) expect(retyped("lifelineLeader", "Ate Bea", "Kuya Nonoy", there)).toBe("Ate Bea")
    // Two names in a box for one are one answer.
    expect(retyped("discipler", "Ate Hannah / Kuya Pao", "Ate Hannah / Kuya Pao", false)).toBeNull()
  })
})
