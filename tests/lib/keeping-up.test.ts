import { describe, expect, it } from "vitest"
import type { Met } from "@/lib/api-types"
import { CAME, laceOf, longestWaitFirst, marked, STUDIED, TALKED, wasStudy, weekBegins, WEEKS, weeksOf } from "@/lib/keeping-up"
import { lastTimesOf, readTalk, type TalkRow } from "@/lib/talks"
import type { AttendanceRow, EventRow } from "@/lib/roster"

const TODAY = "2026-12-26"
const ID = "11111111-1111-4111-8111-111111111111"
const OTHER = "22222222-2222-4222-8222-222222222222"

describe("twelve weeks", () => {
  const none = { talked: [], studied: [], came: [] }

  it("end with today and the six days before it", () => {
    const weeks = weeksOf(TODAY, { ...none, talked: [TODAY, "2026-12-20", "2026-12-19"] })
    expect(weeks).toHaveLength(WEEKS)
    expect(weeks.slice(-3)).toEqual([0, TALKED, TALKED])
    expect(weekBegins(WEEKS - 1, TODAY)).toBe("2026-12-20")
    expect(weekBegins(WEEKS - 2, TODAY)).toBe("2026-12-13")
  })

  it("keep everything there was in a week, and leave out what's too old or hasn't been", () => {
    const weeks = weeksOf(TODAY, { talked: ["2026-12-24", "2026-12-24"], studied: ["2026-12-22"], came: ["2026-12-26", "2026-10-03", "2026-10-02", "2027-01-02"] })
    expect(weeks.at(-1)).toBe(TALKED | STUDIED | CAME)
    // Twelve weeks ago to the day is one day too long ago.
    expect(weeks[0]).toBe(0)
    expect(weeksOf(TODAY, { ...none, came: ["2026-10-04"] })[0]).toBe(CAME)
    expect(weeks.filter((week) => week > 0)).toHaveLength(1)
  })

  it("can have one more thing without losing the rest", () => {
    const before = weeksOf(TODAY, { ...none, came: ["2026-12-22"] })
    expect(marked(before, TODAY, TODAY, TALKED).at(-1)).toBe(CAME | TALKED)
    expect(marked(before, "2027-01-01", TODAY, TALKED)).toBe(before)
    expect(before.at(-1)).toBe(CAME)
  })
})

describe("a lace", () => {
  it("is tight for two weeks, loose until six, and dashed after that or when there's no record", () => {
    const after = (day: string) => laceOf({ day }, TODAY)
    expect([after(TODAY), after("2026-12-12"), after("2026-12-11"), after("2026-11-14"), after("2026-11-13"), laceOf(null, TODAY)]).toEqual([
      "tight", "tight", "loose", "loose", "dashed", "dashed",
    ])
  })

  it("puts whoever has waited longest first", () => {
    const on = (day: string | null) => ({ talked: day ? { day, how: "talked" as const, by: null } : null })
    const people = [on("2026-12-24"), on(null), on("2026-11-01")]
    expect([...people].sort(longestWaitFirst).map(({ talked }) => talked?.day ?? null)).toEqual([null, "2026-11-01", "2026-12-24"])
  })
})

describe("the last times", () => {
  const talk = (over: Partial<TalkRow>): TalkRow => ({ id: ID, member_id: "kyla", leader_id: "hannah", talked_on: "2026-12-01", how: "talked", ...over })
  const met = (over: Partial<Met>): Met => ({ id: ID, day: "2026-12-01", lifelineId: null, ledBy: "hannah", recordedBy: "hannah", studyId: null, passage: null, people: ["kyla"], ...over })
  const event = (id: string, day: string, over: Partial<EventRow> = {}) => ({ id, name: `Event ${id}`, event_date: day, study_id: null, passage: null, ...over }) as EventRow
  const row = (event_id: string, status = "attended") => ({ member_id: "kyla", event_id, status }) as AttendanceRow
  const read = ({
    talks = [] as TalkRow[],
    meetings = [] as Met[],
    events = [] as EventRow[],
    rows = [] as AttendanceRow[],
    followUps = [] as Parameters<typeof lastTimesOf>[3],
  }) =>
    lastTimesOf(
      { today: TODAY, attendance: rows, eventById: new Map(events.map((one) => [one.id, one])) },
      { lifelines: [{ id: "parang", name: "Parang Lifeline", day: 1, startTime: null, place: null, studyId: null, active: true, people: [] }], met: meetings },
      talks,
      followUps,
    )("kyla")

  it("come from whatever was the latest: a talk, a meeting on their own, or a message from Follow-ups", () => {
    expect(read({ talks: [talk({}), talk({ talked_on: "2026-12-20", how: "called", leader_id: "andrea" })] }).talked).toEqual({ day: "2026-12-20", how: "called", by: "andrea" })
    expect(read({ talks: [talk({})], meetings: [met({ day: "2026-12-22" })] }).talked).toEqual({ day: "2026-12-22", how: "met", by: "hannah" })
    const tapped = (action: "messaged" | "replied" | "claimed" | "moved") => ({ member_id: "kyla", leader_id: "bea", action, created_at: "2026-12-23T17:30:00Z" })
    // Half past one in the morning, in Marikina.
    expect(read({ followUps: [tapped("messaged")] }).talked).toEqual({ day: "2026-12-24", how: "messaged", by: "bea" })
    expect(read({ followUps: [tapped("replied")] }).talked).toMatchObject({ how: "messaged" })
    // Saying "I'll do it" isn't doing it, and neither is taking somebody off the list.
    expect(read({ followUps: [tapped("claimed"), tapped("moved")] }).talked).toBeNull()
  })

  it("don't call an evening with everyone a talk, or one on one without the Bible a study", () => {
    const evening = read({ meetings: [met({ lifelineId: "parang", day: "2026-12-21" })] })
    expect(evening).toMatchObject({ talked: null, study: { day: "2026-12-21", at: "Parang Lifeline" } })
    const alone = read({ meetings: [met({ day: "2026-12-21" })] })
    expect(alone).toMatchObject({ talked: { how: "met" }, study: null })
    expect(read({ meetings: [met({ passage: "John 15:1-8" })] }).study).toEqual({ day: "2026-12-01", at: "One on one" })
    expect([wasStudy(met({})), wasStudy(met({ studyId: "the-vine" })), wasStudy(met({ lifelineId: "parang" }))]).toEqual([false, true, true])
  })

  it("count a fellowship as a Bible study when it had one, and only for whoever came", () => {
    const events = [event("a", "2026-12-20"), event("b", "2026-12-06", { passage: "John 15:1-11" }), event("c", "2026-12-24", { study_id: "the-vine" })]
    const { study, weeks, talked } = read({ events, rows: [row("a"), row("b"), row("c", "registered")] })
    expect(study).toEqual({ day: "2026-12-06", at: "Event b" })
    expect(talked).toBeNull()
    expect(weeks.at(-1)).toBe(CAME)
    expect(weeks.at(-3)).toBe(CAME | STUDIED)
  })

  it("are all empty for somebody nothing is known about", () => {
    expect(read({})).toEqual({ talked: null, study: null, weeks: Array(WEEKS).fill(0) })
  })
})

describe("a talk from a phone", () => {
  const sent = { id: ID, personId: OTHER, day: TODAY, how: "talked" }
  it("is taken when it was today or this past year, because an old one can be removed and put back", () => {
    expect(readTalk(sent, TODAY)).toEqual(sent)
    expect(readTalk({ ...sent, day: "2025-12-26" }, TODAY)).toMatchObject({ day: "2025-12-26" })
    expect(readTalk({ ...sent, day: "2026-10-27", how: "messaged" }, TODAY)).toMatchObject({ day: "2026-10-27" })
  })
  it("is today's when they say it was now, whatever their phone thinks", () => {
    for (const day of ["2026-12-27", "2026-12-25", undefined]) expect(readTalk({ ...sent, day, now: true }, TODAY)).toMatchObject({ day: TODAY })
    expect(readTalk({ ...sent, day: "2026-12-27" }, TODAY)).toBeNull()
  })
  it("isn't when it can't be right, and nothing they typed along comes with it", () => {
    for (const wrong of [{ day: "2026-12-27" }, { day: "2025-10-26" }, { day: "soon" }, { how: "prayed" }, { personId: "kyla" }, { id: undefined }]) {
      expect(readTalk({ ...sent, ...wrong }, TODAY), JSON.stringify(wrong)).toBeNull()
    }
    expect(readTalk({ ...sent, notes: "told me about home" }, TODAY)).toEqual(sent)
  })
})
