import { describe, expect, it } from "vitest"
import type { Met } from "@/lib/api-types"
import { type Meeting, onTopOf, readMeeting, withItsMeetings } from "@/lib/discipling"
import { newId } from "@/lib/new-id"
import { aLifeline, aMeeting } from "../helpers/disciples"

describe("a change on top of what's on file by now", () => {
  const was = { day: "2026-12-19", people: ["pao", "josh"], studyId: "the-way", passage: "John 14:1-9" }
  const onFile = (more: Partial<Met> = {}) => aMeeting("m", was.day, was.people, { lifelineId: "concepcion", studyId: was.studyId, passage: was.passage, ...more })
  const change = (more: Partial<Meeting> = {}): Meeting => ({ id: "m", lifelineId: "concepcion", ...was, was, ...more })

  it("is the change, when nobody else touched it", () => {
    const mine = change({ day: "2026-12-20", people: ["pao", "nate"], studyId: null, passage: "Psalm 23" })
    expect(onTopOf(onFile(), mine)).toEqual(mine)
  })

  it("keeps who was added or taken off, the day and the reading that somebody else changed since", () => {
    const now = onFile({ day: "2026-12-20", people: ["josh", "zeke"], studyId: null, passage: "Psalm 23" })
    expect(onTopOf(now, change({ people: ["pao", "josh", "nate"] }))).toMatchObject({ day: "2026-12-20", people: ["josh", "zeke", "nate"], studyId: null, passage: "Psalm 23" })
  })

  it("goes by whoever is saving when both changed the same thing", () => {
    const now = onFile({ day: "2026-12-20", studyId: null, passage: "Psalm 23" })
    expect(onTopOf(now, change({ day: "2026-12-18", studyId: null, passage: null }))).toMatchObject({ day: "2026-12-18", studyId: null, passage: null })
  })

  it("never leaves an evening with nobody there", () => {
    expect(onTopOf(onFile({ people: ["josh"] }), change({ people: ["pao"] })).people).toEqual(["pao"])
  })

  it("is all of it when it doesn't say what it changes: a second try after a lost reply", () => {
    const again = change({ people: ["pao"], was: null })
    expect(onTopOf(onFile({ people: ["josh"] }), again)).toBe(again)
  })
})

it("a day more than a year ago is a slip, unless it's what's on file", async () => {
  const body = { id: newId(), day: "2025-11-01", people: [newId()] }
  expect((await readMeeting(body, "2026-12-26")).problem).toMatch(/more than a year ago/)
  const { meeting } = await readMeeting({ ...body, was: { day: "2025-11-01", people: ["not an id"], studyId: null, passage: null } }, "2026-12-26")
  expect(meeting!.was).toEqual({ day: "2025-11-01", people: [], studyId: null, passage: null })
})

it("a Lifeline comes with its latest twelve times, and the last day of every lesson", () => {
  const met = Array.from({ length: 14 }, (_, i) => aMeeting(`m${i}`, `2026-12-${26 - i}`, ["pao"], { lifelineId: "concepcion", studyId: i % 2 ? null : i > 10 ? "the-way" : "the-vine" }))
  const { met: latest, earlier, read } = withItsMeetings(aLifeline("concepcion", []), [aMeeting("other", "2026-12-26", ["pao"], { studyId: "coming-home" }), ...met])
  expect(latest.map((one) => one.id)).toEqual(met.slice(0, 12).map((one) => one.id))
  expect([earlier, read]).toEqual([true, { "the-vine": "2026-12-26", "the-way": "2026-12-14" }])
  expect(withItsMeetings(aLifeline("concepcion", []), met.slice(0, 12)).earlier).toBe(false)
})
