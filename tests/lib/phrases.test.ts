import { describe, expect, it } from "vitest"
import { Phrases } from "@/lib/phrases"
import { slips } from "@/lib/slips"

const small = new Set(["na", "po"])
const has = (list: string, text: string) => new Phrases(list, small).isIn(text.split(" "))

describe("a list of phrases", () => {
  it("has a word, or either of two, and only whole ones", () => {
    expect(has("hit/hits me", "my friend hits me")).toBe(true)
    expect(has("hit/hits me", "white hits meat")).toBe(false)
    expect(has("hit/hits me", "me hits")).toBe(false)
  })

  it("has words that may be missing, also at the start and at the end", () => {
    for (const text of ["sana ako umuwi", "ako umuwi", "ako umuwi ngayon"]) expect(has("sana? ako umuwi ngayon?", text), text).toBe(true)
    expect(has("sana? ako umuwi", "sana umuwi")).toBe(false)
  })

  it("lets small words come in between, but not others", () => {
    expect(has("ayaw ko umuwi", "ayaw ko na po umuwi")).toBe(true)
    expect(has("ayaw ko umuwi", "ayaw ko sana umuwi")).toBe(false)
  })

  it("skips up to four words where it says so", () => {
    expect(has("took .. pills", "took pills")).toBe(true)
    expect(has("took .. pills", "took a whole bottle of pills")).toBe(true)
    expect(has("took .. pills", "took my dog to the vet for pills")).toBe(false)
  })

  it("finds a piece of a word, or one with a slip in it", () => {
    expect(has("*bully*", "cyberbullying")).toBe(true)
    for (const word of ["mamatay", "mamaty", "mamtay", "mamataay", "nanatay"]) expect(has("~mamatay", word), word).toBe(word !== "nanatay")
  })

  it("starts over when the first way doesn't work out", () => {
    // 'na' can be the small word in between, or the one that's asked for.
    expect(has("gusto na umuwi", "gusto na na umuwi")).toBe(true)
    expect(has("a .. b c", "a b x b c")).toBe(true)
  })

  it("can be taken out of a text, the first line that fits first, as far as it goes", () => {
    const left = (list: string, text: string) => new Phrases(list, small).takenOutOf(text.split(" ")).join(" ")
    expect(left("die of/from laughing", "i will die of laughing today")).toBe("i will today")
    expect(left("a b?\na b c", "a b c")).toBe("c")
    expect(left("x", "nothing here")).toBe("nothing here")
  })
})

it("counts slips of the thumb, and two letters that changed places as less than one", () => {
  expect([slips("john", "john"), slips("jonh", "john"), slips("jhn", "john"), slips("johhn", "john"), slips("jahn", "john")]).toEqual([0, 0.9, 1, 1, 1])
  expect(slips("mark", "luke")).toBeGreaterThan(2)
})
