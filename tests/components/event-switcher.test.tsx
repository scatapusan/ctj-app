// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen } from "@testing-library/react"

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }))

import { likelyEvent, useChosenEvent } from "@/components/admin/event-switcher"
import { anotherIsOn, couldBeOnNow, isOverNow, todaysEvent, whenIsIt } from "@/lib/console-events"
import { manilaDay } from "@/lib/manila"
import { asLeader, aServer } from "../helpers/console-page"
import { anEvent, FakeDoor } from "../helpers/fake-door"

// Newest first, and the latest one first within a day, as the server sends them.
const evening = anEvent("evening", "Christmas Fellowship", { startTime: "17:00:00" })
const morning = anEvent("morning", "Kids Christmas Party", { startTime: "09:00:00" })
const lastMonth = anEvent("november", "Worship Night", { day: "2026-11-27", phase: "past" })
const nextMonth = anEvent("january", "New Year Fellowship", { day: "2027-01-25", phase: "upcoming" })
const closed = { doorClosedAt: "2026-12-25T04:00:00.000Z" }

describe("which event a page opens on", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${manilaDay()}T12:00:00+08:00`) }))
  afterEach(() => vi.useRealTimers())

  it("is the first of today's whose door is still open", () => {
    expect(likelyEvent([nextMonth, evening, morning, lastMonth])!.id).toBe("morning")
    expect(likelyEvent([nextMonth, evening, { ...morning, ...closed }, lastMonth])!.id).toBe("evening")
    expect(likelyEvent([nextMonth, { ...evening, ...closed }, { ...morning, ...closed }, lastMonth])!.id).toBe("evening")
  })

  it("without one today, is the last that was held, else the next", () => {
    expect(likelyEvent([nextMonth, lastMonth])!.id).toBe("november")
    expect(likelyEvent([anEvent("february", "Valentines", { day: "2027-02-14", phase: "upcoming" }), nextMonth])!.id).toBe("january")
    expect(likelyEvent([])).toBeNull()
  })

  it("never points leaders to a hidden event, but opens on it if that's all there is today", () => {
    const hidden = { ...evening, visible: false }
    expect(todaysEvent([hidden, lastMonth])).toBeNull()
    expect(likelyEvent([hidden, lastMonth])!.id).toBe("evening")
  })
})

describe("by the clock", () => {
  const at = (when: string) => new Date(`${when.replace(" ", "T")}:00+08:00`)
  const watchNight = anEvent("watch", "Watch Night", { day: "2026-12-31", startTime: "23:30:00", phase: "past" })
  const newYear = anEvent("newyear", "New Year Service", { day: "2027-01-01", startTime: "09:00:00" })

  it("is still last night's at ten past midnight, for the leaders at its door", () => {
    expect(todaysEvent([newYear, watchNight], at("2027-01-01 00:10"))!.id).toBe("watch")
    expect(todaysEvent([newYear, watchNight], at("2027-01-01 08:10"))!.id).toBe("newyear")
    // They've counted the room and closed it.
    expect(todaysEvent([newYear, { ...watchNight, ...closed }], at("2027-01-01 00:10"))!.id).toBe("newyear")
    // The door of the one that's on doesn't send them away to today's.
    expect(anotherIsOn(watchNight, [newYear, watchNight], at("2027-01-01 00:10"))).toBeNull()
    expect(anotherIsOn(watchNight, [newYear, watchNight], at("2027-01-01 08:10"))!.id).toBe("newyear")
    expect(anotherIsOn(newYear, [newYear, watchNight], at("2027-01-01 00:10"))).toBeNull()
  })

  it("tells a page that was left open at the morning's event, once that one is over", () => {
    const [training, worship] = [anEvent("training", "Training", { day: "2026-12-25", startTime: "10:00:00" }), anEvent("worship", "Worship", { day: "2026-12-25", startTime: "18:00:00" })]
    const seen = (clock: string, event = training) => anotherIsOn(event, [worship, event], at(`2026-12-25 ${clock}`))
    expect(seen("12:00")).toBeNull()
    expect(seen("16:00")!.id).toBe("worship")
    expect(whenIsIt(worship, at("2026-12-25 16:30"))).toBe("today")
    expect(whenIsIt(worship, at("2026-12-25 17:10"))).toBe("on right now")
    // Both are on. It says so, and leaves it to whoever is there.
    const fellowship = { ...training, startTime: "15:00:00" }
    expect(seen("16:30", fellowship)).toBeNull()
    expect(seen("17:10", fellowship)!.id).toBe("worship")
    expect(isOverNow(fellowship, at("2026-12-25 17:10"))).toBe(false)
    expect(anotherIsOn(worship, [worship, fellowship], at("2026-12-25 17:10"))).toBeNull()
    // They've counted the room, so it needn't wait for the six hours.
    expect(seen("12:30", { ...training, ...closed })!.id).toBe("worship")
    // From one that's over to another that's over is no help.
    expect(anotherIsOn(training, [training, { ...worship, startTime: "09:00:00" }], at("2026-12-25 20:00"))).toBeNull()
  })

  it("isn't on right now before its doors are open, also when they open before midnight", () => {
    const countdown = anEvent("countdown", "New Year Countdown", { day: "2027-01-01", startTime: "00:30:00", phase: "upcoming" })
    expect(whenIsIt(countdown, at("2026-12-31 08:00"))).toBe("tonight")
    expect(whenIsIt(countdown, at("2026-12-31 23:40"))).toBe("on right now")
  })

  it("is tonight's, for something at 12:30 AM", () => {
    const eve = { ...evening, day: "2026-12-25" }
    const midnight = anEvent("midnight", "Midnight Prayer", { day: "2026-12-26", startTime: "00:30:00", phase: "upcoming" })
    expect(todaysEvent([midnight, eve], at("2026-12-25 23:40"))!.id).toBe("midnight")
    expect(todaysEvent([midnight, eve], at("2026-12-25 20:00"))!.id).toBe("evening")
  })

  it("is the evening's by the evening, though nobody has closed the morning's door", () => {
    const both = [evening, morning].map((event) => ({ ...event, day: "2026-12-25" }))
    expect(todaysEvent(both, at("2026-12-25 12:00"))!.id).toBe("morning")
    expect(todaysEvent(both, at("2026-12-25 16:30"))!.id).toBe("evening")
  })

  it("is the same one everywhere when two begin together, or nobody has said when they do. Home and the door have them in another order", () => {
    for (const startTime of [null, "17:00:00"]) {
      const both = [evening, morning].map((event) => ({ ...event, day: "2026-12-25", startTime }))
      const now = at("2026-12-25 17:30")
      expect(todaysEvent([...both].reverse(), now)!.id).toBe(todaysEvent(both, now)!.id)
    }
  })

  it("could be on for as long as nobody has said when it begins, that day and the night after it", () => {
    const band = { ...evening, day: "2026-12-25", startTime: null }
    expect(["2026-12-24 23:00", "2026-12-25 08:00", "2026-12-26 01:00", "2026-12-26 06:00"].map((when) => couldBeOnNow(band, at(when)))).toEqual([false, true, true, false])
    expect(couldBeOnNow({ ...band, ...closed }, at("2026-12-25 08:00"))).toBe(false)
    expect(couldBeOnNow({ ...band, startTime: "17:00:00" }, at("2026-12-25 08:00"))).toBe(false)
  })
})

describe("a page that's been open for a while", () => {
  const Page = () => <h1>{useChosenEvent().event?.name}</h1>
  const heading = () => screen.getByRole("heading").textContent

  beforeEach(() =>
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"], now: new Date(`${manilaDay()}T12:00:00+08:00`) }),
  )
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("stays on its event when somebody closes that one's door", async () => {
    const doors = [new FakeDoor({ ...evening }, []), new FakeDoor({ ...morning }, [])]
    aServer(...doors)
    asLeader(<Page />)
    await screen.findByText("Kids Christmas Party")
    Object.assign(doors[1].event, closed)
    doors[0].event.name = "Christmas Fellowship, 5 PM"
    await act(() => vi.advanceTimersByTimeAsync(6 * 60_000))
    expect(heading()).toBe("Kids Christmas Party")
    // The others open on the next one.
    cleanup()
    asLeader(<Page />)
    expect(await screen.findByText("Christmas Fellowship, 5 PM")).toBeInTheDocument()
  })
})
