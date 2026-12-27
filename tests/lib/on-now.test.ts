import { describe, expect, it } from "vitest"
import { checkInWindow } from "@/lib/check-in-window"
import { doorsOpenAt, lastNights, momentOf, nextChange, onNow, type Timed } from "@/lib/on-now"

/** A moment in Marikina, whatever this machine's own time zone is. */
const at = (when: string) => new Date(`${when.replace(" ", "T")}:00+08:00`)
const event = (name: string, day: string, startTime: string | null = null, mode: Timed["mode"] = "checkin") => ({ name, day, startTime, mode })
const names = (events: { name: string }[]) => events.map(({ name }) => name)

const TRAINING = event("Training", "2026-12-27", "10:00:00")
const WORSHIP = event("Worship", "2026-12-27", "18:00:00")
const FELLOWSHIP = event("Fellowship", "2026-12-27", "15:00:00")
const WATCH_NIGHT = event("Watch Night", "2026-12-31", "23:30:00")
const NEW_YEAR = event("New Year Service", "2027-01-01", "09:00:00")

describe("two events on one day", () => {
  it("is the one whose doors are open, whichever was made first", () => {
    for (const events of [[TRAINING, WORSHIP], [WORSHIP, TRAINING]]) {
      const now = (clock: string) => names(onNow(events, at(`2026-12-27 ${clock}`)))
      // Nobody's there yet, and it isn't known which one they'd be early for.
      expect(now("08:00")).toEqual(["Training", "Worship"])
      expect(now("09:00")).toEqual(["Training"])
      expect(now("10:30")).toEqual(["Training"])
      expect(now("15:59")).toEqual(["Training"])
      // Six hours later nobody is at the training anymore.
      expect(now("16:00")).toEqual(["Worship"])
      expect(now("17:30")).toEqual(["Worship"])
      expect(now("23:59")).toEqual(["Worship"])
    }
  })

  it("is both when both could be, the last to start first", () => {
    expect(names(onNow([TRAINING, FELLOWSHIP], at("2026-12-27 14:30")))).toEqual(["Fellowship", "Training"])
    // One of them has no time on file, so it could be on at any time.
    expect(names(onNow([event("Practice", "2026-12-27"), TRAINING], at("2026-12-27 10:30")))).toEqual(["Training", "Practice"])
  })

  it("has a fellowship before a retreat that begins on the same morning", () => {
    const retreat = event("Retreat", "2026-12-27", "10:30:00", "retreat")
    expect(names(onNow([retreat, TRAINING], at("2026-12-27 10:45")))).toEqual(["Training", "Retreat"])
  })
})

describe("a night that runs past midnight", () => {
  it("is still on, and the next day's only from an hour before that one", () => {
    const now = (when: string) => names(onNow([WATCH_NIGHT, NEW_YEAR], at(when)))
    expect(now("2026-12-31 22:29")).toEqual(["Watch Night"])
    expect(now("2026-12-31 23:45")).toEqual(["Watch Night"])
    expect(now("2027-01-01 00:10")).toEqual(["Watch Night"])
    expect(now("2027-01-01 05:29")).toEqual(["Watch Night"])
    expect(now("2027-01-01 05:30")).toEqual(["New Year Service"])
    expect(momentOf(NEW_YEAR, at("2027-01-01 07:59"))).toBe("later")
    expect(momentOf(NEW_YEAR, at("2027-01-01 08:00"))).toBe("on")
  })

  it("has to be asked about when neither has a time on file", () => {
    const events = [event("New Year Service", "2027-01-01"), event("Watch Night", "2026-12-31")]
    expect(names(onNow(events, at("2027-01-01 00:10")))).toEqual(["New Year Service", "Watch Night"])
    expect(names(onNow(events, at("2027-01-01 05:00")))).toEqual(["New Year Service"])
  })

  it("can be checked in to the next morning, when nothing else is on", () => {
    const lockIn = event("Lock-in", "2026-12-26", "20:00:00")
    expect(names(lastNights([lockIn, event("Kids Party", "2026-12-26", "09:00:00")], at("2026-12-27 08:00")))).toEqual(["Lock-in"])
    expect(lastNights([lockIn], at("2026-12-27 12:00"))).toEqual([])
    // Sunday's fellowship isn't what somebody looks for on Monday.
    expect(lastNights([FELLOWSHIP], at("2026-12-28 08:00"))).toEqual([])
    expect(names(lastNights([event("No time", "2026-12-27")], at("2026-12-28 08:00")))).toEqual(["No time"])
  })
})

describe("something at 12:30 AM", () => {
  const MIDNIGHT = event("Midnight Prayer", "2026-12-29", "00:30:00")

  it("has its doors open on the evening before", () => {
    expect(doorsOpenAt(MIDNIGHT)).toEqual(at("2026-12-28 23:30"))
    expect(checkInWindow(MIDNIGHT, at("2026-12-27 23:59"))).toBe("upcoming")
    expect(checkInWindow(MIDNIGHT, at("2026-12-28 08:00"))).toBe("open")
    expect(momentOf(MIDNIGHT, at("2026-12-28 23:29"))).toBe("later")
    expect(momentOf(MIDNIGHT, at("2026-12-28 23:40"))).toBe("on")
    expect(momentOf(MIDNIGHT, at("2026-12-29 02:00"))).toBe("on")
    expect(checkInWindow(MIDNIGHT, at("2026-12-30 23:59"))).toBe("open")
    expect(checkInWindow(MIDNIGHT, at("2026-12-31 00:00"))).toBe("over")
  })
})

describe("an event by itself", () => {
  it("can be checked in to on its day and the day after, with or without a time", () => {
    for (const startTime of [null, "15:00:00", "06:00:00"]) {
      const one = { day: "2026-12-27", startTime }
      const window = (when: string) => checkInWindow(one, at(when))
      expect([window("2026-12-26 23:59"), window("2026-12-27 00:00"), window("2026-12-28 23:59"), window("2026-12-29 00:00")], String(startTime)).toEqual(["upcoming", "open", "open", "over"])
    }
  })

  it("stays the one of that day after it's over, for whoever forgot", () => {
    expect(momentOf(FELLOWSHIP, at("2026-12-27 21:00"))).toBe("done")
    expect(names(onNow([FELLOWSHIP], at("2026-12-27 23:00")))).toEqual(["Fellowship"])
    expect(onNow([FELLOWSHIP], at("2026-12-28 00:01"))).toEqual([])
  })
})

it("says when that changes, for a page that stays open", () => {
  const now = (when: string) => nextChange([TRAINING, WORSHIP], at(when))
  expect(now("2026-12-27 08:00")).toBe(at("2026-12-27 09:00").getTime())
  expect(now("2026-12-27 09:00")).toBe(at("2026-12-27 16:00").getTime())
  expect(now("2026-12-27 16:30")).toBe(at("2026-12-27 17:00").getTime())
  expect(now("2026-12-27 17:30")).toBe(at("2026-12-28 00:00").getTime())
  expect(now("2026-12-28 00:00")).toBeNull()
  expect(nextChange([event("No time", "2026-12-27")], at("2026-12-27 12:00"))).toBe(at("2026-12-28 05:00").getTime())
})
