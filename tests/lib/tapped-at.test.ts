import { describe, expect, it } from "vitest"
import { arrivalStamp, tappedAt } from "@/lib/manila"

const DAY = "2026-12-25"
const evening = new Date("2026-12-25T19:00:00.123+08:00")
const nextMorning = new Date("2026-12-26T09:30:00+08:00")
/** What the list says, for a tap that reached the server at `now`. */
const saved = (sent: unknown, now: Date) => arrivalStamp(DAY, "15:00:00", tappedAt(sent, DAY, now))

describe("a tap that had to wait for signal", () => {
  it("keeps its time to the millisecond, which is how the phone knows it again", () => {
    expect(saved(evening.toISOString(), new Date("2026-12-25T19:20:00+08:00"))).toBe(evening.toISOString())
  })

  it("keeps it until the next morning, and even until somebody opens that phone next month", () => {
    expect(saved(evening.toISOString(), nextMorning)).toBe(evening.toISOString())
    expect(saved(evening.toISOString(), new Date("2027-01-20T10:00:00+08:00"))).toBe(evening.toISOString())
  })

  it("may be a moment ahead, because two clocks are never quite together", () => {
    const now = new Date(evening.getTime() - 2000)
    expect(saved(evening.toISOString(), now)).toBe(evening.toISOString())
  })
})

describe("a phone with the wrong date", () => {
  it("doesn't get to say when people came", () => {
    const now = new Date("2026-12-25T19:20:00+08:00")
    for (const wrong of ["2031-01-01T00:00:00Z", "2026-12-25T22:20:00+08:00", "2026-12-24T01:00:00+08:00", "yesterday", 5, undefined]) {
      expect(saved(wrong, now), String(wrong)).toBe(now.toISOString())
    }
  })
})
