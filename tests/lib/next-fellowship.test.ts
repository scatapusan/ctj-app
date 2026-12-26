import { describe, expect, it } from "vitest"
import { nextFellowship } from "@/lib/next-fellowship"

const event = (name: string, event_date: string, more: Record<string, unknown> = {}) => ({
  name,
  event_date,
  is_active: true,
  registration_mode: "checkin",
  start_time: "15:00:00",
  ...more,
})
const EVENTS = [
  event("Christmas Fellowship", "2026-12-25"),
  event("Encounter Retreat", "2027-01-15", { registration_mode: "retreat" }),
  event("Cancelled", "2027-01-10", { is_active: false }),
  event("New Year Fellowship", "2027-01-25"),
]
const at = (clock: string) => ({ now: new Date(`2026-12-25T${clock}:00+08:00`) })

describe("the next fellowship", () => {
  it("is today's until it starts", () => {
    expect(nextFellowship(EVENTS, at("05:30"))).toEqual({ name: "Christmas Fellowship", day: "2026-12-25", startTime: "15:00:00" })
    expect(nextFellowship(EVENTS, at("15:30"))?.name).toBe("New Year Fellowship")
  })

  it("is never a retreat, or one that's been called off", () => {
    expect(nextFellowship(EVENTS, at("20:00"))?.name).toBe("New Year Fellowship")
  })

  it("after an event is the one that follows it, however early it's asked", () => {
    expect(nextFellowship(EVENTS, { after: "2026-12-25", ...at("05:30") })?.name).toBe("New Year Fellowship")
    expect(nextFellowship(EVENTS, { after: "2027-01-25", ...at("05:30") })).toBeNull()
  })
})
