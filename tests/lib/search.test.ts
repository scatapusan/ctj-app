import { describe, expect, it } from "vitest"
import { searchPeople } from "@/lib/search"

const person = (firstName: string, lastName: string, nickname: string | null = null) => ({ firstName, lastName, nickname })
const people = [
  person("Bernadette Marie", "Santiago", "Bea"),
  person("Juan Carlo", "DelaCruz", "JC"),
  person("Hannah", "Pascual"),
  person("Anna", "Dela Cruz"),
  person("Niño", "Peñaflor"),
  person("Carlo", "Bautista"),
]
const found = (query: string) => searchPeople(people, query).map((p) => p.nickname ?? p.firstName)

describe("finding someone at the door", () => {
  it("matches the start of each word, nickname included", () => {
    expect(found("be san")).toEqual(["Bea"])
    expect(found("marie")).toEqual(["Bea"])
    expect(found("an")).toEqual(["Anna"]) // not Hannah, not Juan, not Santiago
  })

  it("doesn't care about accents or capitals", () => {
    expect(found("NINO")).toEqual(["Niño"])
    expect(found("penaflor")).toEqual(["Niño"])
    expect(found("peña")).toEqual(["Niño"])
  })

  it("finds a surname however it was saved or typed", () => {
    for (const query of ["delacruz", "dela cruz", "DelaCruz", "cruz"]) {
      expect(found(query).sort(), query).toEqual(["Anna", "JC"])
    }
    expect(found("juan dela")).toEqual(["JC"])
  })

  it("puts what people are called before their surname or middle names", () => {
    expect(found("ba")).toEqual(["Carlo"])
    expect(found("carlo")).toEqual(["Carlo", "JC"])
  })

  it("leaves the list alone with nothing typed, and says no when there's nobody", () => {
    expect(searchPeople(people, "  ")).toBe(people)
    expect(found("zz")).toEqual([])
  })
})
