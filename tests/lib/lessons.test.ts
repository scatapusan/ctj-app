import { describe, expect, it } from "vitest"
import { differences, splitQuestions, toSend, toWords } from "@/components/admin/studies/words"
import { onAPlate } from "@/components/public/study/passage-plate"
import type { Study } from "@/lib/api-types"
import { weAreIn } from "@/lib/event-texts"
import { freeSlug, slugFor } from "@/lib/studies/library"
import { inSeries, nextInSeries } from "@/lib/studies/series"

const study = (more: Partial<Study> = {}): Study => ({
  id: "s1",
  slug: "the-vine",
  title: "The vine",
  passage: "John 15:1-11",
  series: "I am",
  position: 6,
  bigIdea: "Stay close to Jesus.",
  opener: null,
  questions: ["Who is the vine?", "What is fruit?"],
  liveIt: null,
  prayer: null,
  memoryVerse: "John 15:5",
  leaderNotes: null,
  starter: null,
  published: true,
  updatedAt: "2026-12-26T08:00:00Z",
  ...more,
})

describe("questions typed or pasted into one box", () => {
  it.each([
    ["1. Who is the vine?\n2) What is fruit?\n- What helps you?", ["Who is the vine?", "What is fruit?", "What helps you?"]],
    ["Who is the vine?\r\n\r\n   \r\n• What is fruit?\r\n", ["Who is the vine?", "What is fruit?"]],
    // Enter at the end of one starts the next. In front of it, it makes room above.
    ["Who is the vine?\n", ["Who is the vine?", ""]],
    ["\nWho is the vine?", ["", "Who is the vine?"]],
    ["\n", [""]],
    // A number a question begins with isn't its place in the list.
    ["12 disciples followed him. Why 12?\nWhat would you leave behind?", ["12 disciples followed him. Why 12?", "What would you leave behind?"]],
  ])("%j", (typed, questions) => {
    expect(splitQuestions(typed)).toEqual(questions)
  })
})

describe("what a leader changed", () => {
  it("is nothing when a lesson is only opened", () => {
    expect(differences(toSend(toWords(study())), toSend(toWords(study())))).toEqual([])
  })

  it("leaves out empty questions and spaces, and names each part that differs", () => {
    const words = toWords(study())
    const same = { ...words, title: " The vine ", questions: [...words.questions, { id: "new", text: "  " }] }
    expect(differences(toSend(same), toSend(words))).toEqual([])
    const changed = { ...words, series: "", questions: [...words.questions].reverse() }
    // A lesson that stands alone has no place in anything.
    expect(differences(toSend(changed), toSend(words))).toEqual(["series", "position", "questions"])
  })
})

describe("lessons in their series", () => {
  const list = [
    study({ id: "a", series: "I am", position: 1 }),
    study({ id: "b", series: "I am", position: 2 }),
    study({ id: "c", series: null, position: null }),
    study({ id: "d", series: null, position: null }),
  ]

  it("stay together, with the ones that stand alone in one group", () => {
    expect(inSeries(list).map(({ series, lessons }) => [series, lessons.map((one) => one.id)])).toEqual([
      ["I am", ["a", "b"]],
      [null, ["c", "d"]],
    ])
  })

  it("lead to the next one, but never out of the series", () => {
    expect(nextInSeries(list, list[0])?.id).toBe("b")
    expect(nextInSeries(list, list[1])).toBeNull()
    expect(nextInSeries(list, list[2])).toBeNull()
  })
})

describe("a lesson's address", () => {
  it("comes from its title, and is never one that's taken", () => {
    expect(slugFor("When you can't stop worrying")).toBe("when-you-cant-stop-worrying")
    expect(slugFor("Peñafrancia: ¿Qué es esto?")).toBe("penafrancia-que-es-esto")
    expect(slugFor("!?")).toBe("lesson")
    expect(freeSlug("the-vine", ["the-vine", "the-vine-2"])).toBe("the-vine-3")
    // /study/plans has the reading plans.
    expect(freeSlug(slugFor("Plans"), [])).toBe("plans-2")
  })
})

describe("a passage on its plate", () => {
  it.each([
    ["John 15:1-11", { book: "John", chapter: "15", verses: "1-11", more: false }],
    ["1 Corinthians 13:4-8", { book: "1 Corinthians", chapter: "13", verses: "4-8", more: false }],
    ["Psalm 23", { book: "Psalm", chapter: "23", verses: undefined, more: false }],
    ["Mark 1-2", { book: "Mark", chapter: "1-2", verses: undefined, more: false }],
    ["Mark 5:21-6:6", { book: "Mark", chapter: "5", verses: "21-6:6", more: false }],
    ["Jude", { book: "Jude", chapter: undefined, verses: undefined, more: false }],
    ["Proverbs 13:20; 17:17", { book: "Proverbs", chapter: "13", verses: "20", more: true }],
  ])("%s", (passage, plate) => {
    expect(onAPlate(passage)).toEqual(plate)
  })

  it("isn't there for something that can't be read", () => {
    expect(onAPlate("the bit about the sheep")).toBeNull()
  })
})

describe("what we're in", () => {
  it.each([
    ["2026-12-27", "We'll be in"],
    ["2026-12-26", "Today we're in"],
    // The fellowship that began last night and hasn't finished.
    ["2026-12-25", "We're in"],
  ])("%s: %s", (day, words) => {
    expect(weAreIn(day, "2026-12-26")).toBe(words)
  })
})
