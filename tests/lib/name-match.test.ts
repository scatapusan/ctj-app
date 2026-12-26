import { describe, expect, it } from "vitest"
import { matchName, splitNames } from "@/lib/name-match"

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
})
