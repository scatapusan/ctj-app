import { describe, expect, it } from "vitest"
import { laterToday, lifelineInvite, likelyDay, nextForTwo, nextMeets } from "@/lib/discipling-rules"
import { aMeeting, STUDIES } from "../helpers/disciples"

/** A Saturday. */
const today = "2026-12-26"

describe("when a Lifeline meets", () => {
  it("counts today, and knows when it moves around", () => {
    expect(nextMeets({ day: 6 }, today)).toBe("2026-12-26")
    expect(nextMeets({ day: 0 }, today)).toBe("2026-12-27")
    expect(nextMeets({ day: 5 }, today)).toBe("2027-01-01")
    expect(nextMeets({ day: null }, today)).toBeNull()
  })

  it("begins We met with the last usual day, then with today, then with an evening somebody forgot", () => {
    const [saturdays, fridays, whenever] = [{ day: 6 }, { day: 5 }, { day: null }]
    expect(likelyDay(saturdays, ["2026-12-19"], today)).toBe(today)
    // The morning after. Once last night is on file, it's about today.
    expect(likelyDay(fridays, ["2026-12-18"], today)).toBe("2026-12-25")
    expect(likelyDay(fridays, ["2026-12-25"], today)).toBe(today)
    expect(likelyDay(whenever, ["2026-12-25"], today)).toBe(today)
    expect(likelyDay({ day: 0 }, [], today)).toBe("2026-12-20")
    // Today is on file.
    expect(likelyDay(saturdays, [today, "2026-12-12"], today)).toBe("2026-12-19")
    expect(likelyDay(saturdays, [today, "2026-12-19", "2026-12-12"], today)).toBe("2026-12-05")
    expect(likelyDay(fridays, [today], today)).toBe("2026-12-25")
    expect(likelyDay(whenever, [today], today)).toBe("2026-12-25")
  })

  it("is tonight from six o'clock on, and today before that or when nobody said", () => {
    expect(laterToday({ startTime: "19:00:00" })).toBe("Tonight, 7 PM")
    expect(laterToday({ startTime: "17:30" })).toBe("Today, 5:30 PM")
    expect(laterToday({ startTime: null })).toBe("Today")
  })
})

describe("the words for the group chat", () => {
  const lifeline = { startTime: "19:00:00", place: "Paolo's house, Concepcion Uno" }
  const reading = { passage: "John 15:1-11", link: "https://ctj.test/study/the-vine" }
  const said = (day: string | null, more = {}) => lifelineInvite({ ...lifeline, ...more }, { day, today, reading })

  it("say when, where and what", () => {
    expect(said(today)).toBe("Lifeline tonight, 7 PM, at Paolo's house, Concepcion Uno. We're reading John 15:1-11: https://ctj.test/study/the-vine")
    expect(said("2026-12-27")).toContain("Lifeline tomorrow, 7 PM, at")
    expect(said("2027-01-01")).toContain("Lifeline on Friday, 7 PM, at")
    // They've just met, so it's about the next one.
    expect(said("2027-01-02")).toContain("Lifeline next Saturday, 7 PM, at")
  })

  it("leave out what isn't on file", () => {
    expect(lifelineInvite({ startTime: null, place: null }, { day: null, today, reading: null })).toBe("Lifeline this week.")
    expect(lifelineInvite({ startTime: null, place: "Church" }, { day: today, today, reading: null })).toBe("Lifeline today, at Church.")
  })

  it("read right for a place that isn't a place", () => {
    expect(said(today, { place: "Online, on Messenger" })).toContain("tonight, 7 PM, online, on Messenger.")
    expect(said(today, { place: "Zoom" })).toContain("tonight, 7 PM, on Zoom.")
    expect(said(today, { place: "At the covered court" })).toContain("tonight, 7 PM, at the covered court.")
    expect(said(today, { place: "Ona's house" })).toContain("tonight, 7 PM, at Ona's house.")
  })
})

describe("the next lesson for two people", () => {
  const next = (covered: string[], alone: string | null) =>
    nextForTwo(STUDIES, { covered, lastOneOnOne: alone ? aMeeting("m", today, ["josh"], { studyId: alone }) : null })?.slug

  it("goes on from what they read on their own, not from their Lifeline", () => {
    // At the Lifeline last night it was "The way", and there it will go on to "The vine".
    expect(next(["the-way", "who-is-this-man"], "who-is-this-man")).toBe("coming-home")
    expect(next(["the-way"], null)).toBe("who-is-this-man")
  })

  it("doesn't offer what they've been through already, or anything once they've read it all", () => {
    expect(next(["coming-home", "who-is-this-man"], "coming-home")).toBe("the-way")
    expect(next(STUDIES.map((study) => study.id), "the-way")).toBeUndefined()
  })
})
