import { describe, expect, it } from "vitest"
import {
  addArrivals,
  drawInstead,
  drawNext,
  makeGroups,
  NO_DRAW,
  notInGroups,
  randomBelow,
  shuffled,
  type Draw,
  type Group,
  type Groupable,
  type GroupRules,
  type Shuffle,
} from "@/lib/groups"

const asTheyCome: Shuffle = (items) => [...items]
const USUAL: GroupRules = { size: 7, apart: true, leaderEach: true }

/** A room: so many Youth, YA and people with no birthday, and leaders on top of those. */
function room({ youth = 0, ya = 0, unknown = 0, leaders = 0, youngLeaders = 0 }): Groupable[] {
  const some = (n: number, prefix: string, bracket: Groupable["bracket"], leader = false) =>
    Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, bracket, leader }))
  return [
    ...some(youth, "youth", "youth"),
    ...some(ya, "ya", "ya"),
    ...some(unknown, "unknown", null),
    ...some(leaders, "leader", "ya", true),
    ...some(youngLeaders, "young-leader", "youth", true),
  ]
}

const sizes = (groups: Group[]) => groups.map((group) => group.ids.length)
const spread = (numbers: number[]) => (numbers.length === 0 ? 0 : Math.max(...numbers) - Math.min(...numbers))
const leadersIn = (group: Group) => group.ids.filter((id) => id.includes("leader")).length

function expectEveryoneOnce(groups: Group[], people: Groupable[]) {
  expect(groups.flatMap((group) => group.ids).sort()).toEqual(people.map((person) => person.id).sort())
}

function expectEven(groups: Group[]) {
  for (const bracket of ["youth", "ya", null]) {
    expect(spread(sizes(groups.filter((group) => group.bracket === bracket)))).toBeLessThanOrEqual(1)
  }
}

describe("making groups", () => {
  it.each([
    ["6 people", room({ youth: 5, leaders: 1 })],
    ["7 people", room({ youth: 4, ya: 2, leaders: 1 })],
    ["23 people", room({ youth: 12, ya: 7, unknown: 1, leaders: 3 })],
    ["50 people", room({ youth: 26, ya: 12, unknown: 3, leaders: 7, youngLeaders: 2 })],
    ["more leaders than anyone else", room({ youth: 3, ya: 4, leaders: 13 })],
    ["only leaders", room({ leaders: 11 })],
    ["no leaders", room({ youth: 14, ya: 9 })],
    ["nobody with a birthday on file", room({ unknown: 15 })],
  ])("puts everyone in exactly one group, evenly: %s", (_, people) => {
    for (const size of [3, 5, 7, 10]) {
      for (const apart of [true, false]) {
        for (const leaderEach of [true, false]) {
          const groups = makeGroups(people, { size, apart, leaderEach }, shuffled)
          expectEveryoneOnce(groups, people)
          expectEven(groups)
          expect(Math.min(...sizes(groups))).toBeGreaterThan(1)
          if (leaderEach) expect(spread(groups.map(leadersIn))).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it("holds for a thousand rooms nobody thought of", () => {
    for (let i = 0; i < 1000; i++) {
      const people = room({
        youth: randomBelow(30),
        ya: randomBelow(20),
        unknown: randomBelow(6),
        leaders: randomBelow(9),
        youngLeaders: randomBelow(4),
      })
      const rules = { size: 3 + randomBelow(8), apart: randomBelow(2) === 0, leaderEach: randomBelow(2) === 0 }
      const groups = makeGroups(people, rules, shuffled)
      expectEveryoneOnce(groups, people)
      expectEven(groups)
      if (people.length > 1) expect(Math.min(...sizes(groups))).toBeGreaterThan(1)
      if (rules.leaderEach) expect(spread(groups.map(leadersIn))).toBeLessThanOrEqual(1)
    }
  })

  it("comes as close as it can to the size asked for", () => {
    const plain = { size: 7, apart: false, leaderEach: false }
    expect(sizes(makeGroups(room({ youth: 6 }), plain, asTheyCome))).toEqual([6])
    expect(sizes(makeGroups(room({ youth: 10 }), plain, asTheyCome))).toEqual([5, 5])
    expect(sizes(makeGroups(room({ youth: 23 }), plain, asTheyCome))).toEqual([8, 8, 7])
    expect(sizes(makeGroups(room({ youth: 50 }), plain, asTheyCome))).toEqual([8, 7, 7, 7, 7, 7, 7])
  })

  it("keeps Youth and YA apart, whoever is leading", () => {
    const groups = makeGroups(room({ youth: 13, ya: 8, leaders: 4 }), USUAL, shuffled)
    for (const group of groups) {
      const others = group.ids.filter((id) => !id.includes("leader"))
      expect(others.every((id) => id.startsWith(group.bracket!))).toBe(true)
    }
    expect(new Set(groups.map((group) => group.bracket))).toEqual(new Set(["youth", "ya"]))
  })

  it("puts people with no birthday on file with Youth", () => {
    const groups = makeGroups(room({ youth: 6, ya: 7, unknown: 1 }), USUAL, shuffled)
    expect(groups.find((group) => group.ids.includes("unknown0"))?.bracket).toBe("youth")
  })

  it("lists the leader first, and gives Youth theirs first when there aren't enough", () => {
    const groups = makeGroups(room({ youth: 14, ya: 7, leaders: 2 }), USUAL, shuffled)
    expect(groups.map((group) => [group.bracket, leadersIn(group)])).toEqual([
      ["youth", 1],
      ["youth", 1],
      ["ya", 0],
    ])
    expect(groups[0].ids[0]).toMatch(/^leader/)
  })

  it("doesn't leave the only YA in a group of their own", () => {
    const people = room({ youth: 9, ya: 1 })
    const groups = makeGroups(people, USUAL, shuffled)
    expectEveryoneOnce(groups, people)
    expect(groups.every((group) => group.bracket === null && group.ids.length === 5)).toBe(true)
  })

  it("never pairs one young person with just a leader", () => {
    const groups = makeGroups(room({ youth: 3, ya: 5, leaders: 10 }), { ...USUAL, size: 3 }, shuffled)
    for (const group of groups) expect(group.ids.length - leadersIn(group)).toBeGreaterThan(1)
  })
})

describe("people who come in late", () => {
  const people = room({ youth: 13, ya: 8, leaders: 3 })
  const groups = makeGroups(people, USUAL, asTheyCome)

  it("go to the smallest group that fits, and nobody else moves", () => {
    const late: Groupable[] = [
      { id: "late-youth", bracket: "youth", leader: false },
      { id: "late-ya", bracket: "ya", leader: false },
    ]
    const present = [...people, ...late]
    expect(notInGroups(groups, present)).toEqual(late)
    const after = addArrivals(groups, present, USUAL)
    expectEveryoneOnce(after, present)
    expectEven(after)
    groups.forEach((group, i) => expect(after[i].ids.slice(0, group.ids.length)).toEqual(group.ids))
    expect(after.find((group) => group.ids.includes("late-ya"))?.bracket).toBe("ya")
  })

  it("a late leader goes to a group that doesn't have one", () => {
    const few = room({ youth: 14, ya: 7, leaders: 2 })
    const late = { id: "late-leader", bracket: "ya" as const, leader: true }
    const after = addArrivals(makeGroups(few, USUAL, shuffled), [...few, late], USUAL)
    expect(after.map(leadersIn)).toEqual([1, 1, 1])
    expect(after[2].ids[0]).toBe("late-leader")
  })

  it("a YA still gets a place when there are only Youth groups", () => {
    const youth = room({ youth: 12 })
    const after = addArrivals(makeGroups(youth, USUAL, shuffled), [...youth, ...room({ ya: 1 })], USUAL)
    expect(after.flatMap((group) => group.ids)).toContain("ya0")
  })
})

describe("the draw", () => {
  const present = ["a", "b", "c", "d"]
  const first = () => 0

  it("picks everyone once before anyone twice, then starts over with someone else", () => {
    let draw: Draw = NO_DRAW
    for (let i = 0; i < 4; i++) draw = drawNext(present, draw, randomBelow)
    expect([...draw.picked].sort()).toEqual(present)
    const last = draw.picked[3]
    draw = drawNext(present, draw, randomBelow)
    expect(draw.picked).toHaveLength(1)
    expect(draw.picked[0]).not.toBe(last)
  })

  it("takes someone who isn't in the room off the list, and tries them again last", () => {
    let draw = drawInstead(present, drawNext(present, NO_DRAW, first), first)
    expect(draw).toEqual({ picked: ["b"], away: ["a"] })
    draw = drawNext(present, drawNext(present, draw, first), first)
    expect(draw.picked).toEqual(["b", "c", "d"])
    expect(drawNext(present, draw, first).picked).toEqual(["b", "c", "d", "a"])
  })

  it("never offers the same person again when they've just been passed over", () => {
    for (const draw of [
      { picked: ["a", "b", "c", "d"], away: [] },
      { picked: ["b", "c", "d"], away: ["a"] },
      { picked: ["d"], away: ["a", "b", "c"] },
    ]) {
      const next = drawInstead(present, draw, randomBelow)
      expect(next.picked.at(-1)).not.toBe("d")
      expect(next.away).toContain("d")
    }
  })

  it("copes with an empty room and with one person", () => {
    expect(drawNext([], NO_DRAW, first)).toEqual(NO_DRAW)
    expect(drawNext(["a"], drawNext(["a"], NO_DRAW, first), first).picked).toEqual(["a"])
  })
})
