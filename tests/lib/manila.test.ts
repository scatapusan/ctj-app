import { describe, it, expect } from "vitest"
import {
  addDays,
  ageOn,
  arrivalStamp,
  clockTime,
  daysBetween,
  isDay,
  lastSundayOfMonth,
  manilaDay,
  manilaDayStart,
  momentLabel,
  monthName,
  nextBirthday,
  parseDay,
  relativeDay,
  shortDay,
  startTimeLabel,
  weekday,
} from "@/lib/manila"

describe("what day is it in Marikina", () => {
  it("is already tomorrow there while the server is still on today", () => {
    // 24 Dec, 6 p.m. in London is 2 a.m. on Christmas Day in Manila.
    expect(manilaDay("2026-12-24T18:00:00Z")).toBe("2026-12-25")
  })

  it("keeps a morning event on its own day", () => {
    // 7:30 a.m. Sunday in Manila is still Saturday in UTC — the old code
    // counted these check-ins under the day before.
    expect(manilaDay("2026-11-21T23:30:00Z")).toBe("2026-11-22")
  })

  it("starts the day at midnight Manila time, not midnight UTC", () => {
    expect(manilaDayStart("2026-11-22").toISOString()).toBe("2026-11-21T16:00:00.000Z")
  })
})

describe("when someone arrived", () => {
  const now = new Date("2026-12-25T08:00:00Z") // 4 PM on Christmas Day

  it("is now, on the day and the night after", () => {
    expect(arrivalStamp("2026-12-25", "15:00:00", now)).toBe(now.toISOString())
    expect(arrivalStamp("2026-12-24", null, now)).toBe(now.toISOString())
  })

  it("is the event's own day when a leader adds them later", () => {
    expect(arrivalStamp("2026-08-30", "07:00:00", now)).toBe("2026-08-29T23:00:00.000Z")
    expect(manilaDay(arrivalStamp("2026-08-30", null, now))).toBe("2026-08-30")
  })
})

describe("day arithmetic", () => {
  it("crosses months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29")
    expect(daysBetween("2026-11-22", "2026-12-25")).toBe(33)
    expect(daysBetween("2026-12-25", "2026-11-22")).toBe(-33)
  })

  it("refuses dates that do not exist", () => {
    expect(parseDay("2026-02-31")).toBeNull()
    expect(parseDay("not a date")).toBeNull()
    expect(isDay("2026-02-28")).toBe(true)
    expect(isDay("2026-2-28")).toBe(false)
    expect(isDay("2026-02-28T00:00:00Z")).toBe(false)
    expect(isDay(null)).toBe(false)
  })
})

describe("labels", () => {
  it("speaks relative to today", () => {
    const today = "2026-12-25"
    expect(relativeDay("2026-12-25", today)).toBe("Today")
    expect(relativeDay("2026-12-26", today)).toBe("Tomorrow")
    expect(relativeDay("2026-12-24", today)).toBe("Yesterday")
    expect(relativeDay("2026-12-31", today)).toBe("in 6 days")
    expect(relativeDay("2026-11-22", today)).toBe("5 weeks ago")
    expect(relativeDay("2026-08-30", today)).toBe("4 months ago")
  })

  it("shows the year only when it is not this one", () => {
    expect(shortDay("2026-11-22", "2026-12-25")).toBe("Nov 22")
    expect(shortDay("2027-01-31", "2026-12-25")).toBe("Jan 31, 2027")
  })

  it("names the weekday and the month without a time-zone slip", () => {
    expect([weekday("2026-11-22"), weekday("2026-11-22", "short")]).toEqual(["Sunday", "Sun"])
    expect([monthName("2026-12-01"), monthName("2026-12-31", "short")]).toEqual(["December", "Dec"])
  })

  it("shows Manila clock times wherever the code runs", () => {
    expect(clockTime("2026-11-22T07:42:00Z")).toBe("3:42 PM")
    expect(momentLabel("2025-11-21T23:30:00Z")).toBe("Nov 22, 2025, 7:30 AM")
    expect(clockTime("garbage")).toBe("")
  })

  it("reads stored start times", () => {
    expect(startTimeLabel("15:00:00")).toBe("3:00 PM")
    expect(startTimeLabel("00:30")).toBe("12:30 AM")
    expect(startTimeLabel("12:00")).toBe("12:00 PM")
    expect(startTimeLabel(null)).toBe("")
  })
})

describe("ages and birthdays", () => {
  it("counts whole years on the day asked about", () => {
    expect(ageOn("2010-08-30", "2026-08-29")).toBe(15)
    expect(ageOn("2010-08-30", "2026-08-30")).toBe(16)
    expect(ageOn("2030-01-01", "2026-08-30")).toBeNull()
    expect(ageOn(null, "2026-08-30")).toBeNull()
  })

  it("finds the next birthday, counting today", () => {
    expect(nextBirthday("2005-12-25", "2026-12-25")).toBe("2026-12-25")
    expect(nextBirthday("2005-12-24", "2026-12-25")).toBe("2027-12-24")
    expect(nextBirthday("2005-01-05", "2026-12-25")).toBe("2027-01-05")
  })

  it("greets leap-day babies every year", () => {
    expect(nextBirthday("2008-02-29", "2027-01-10")).toBe("2027-02-28")
    expect(nextBirthday("2008-02-29", "2028-01-10")).toBe("2028-02-29")
  })
})

describe("the usual fellowship day", () => {
  it("is the last Sunday of the month", () => {
    expect(lastSundayOfMonth(2026, 5)).toBe("2026-06-28")
    expect(lastSundayOfMonth(2026, 8)).toBe("2026-09-27")
    expect(lastSundayOfMonth(2027, 0)).toBe("2027-01-31")
  })
})
