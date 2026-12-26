// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen } from "@testing-library/react"

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }))

import { likelyEvent, useChosenEvent } from "@/components/admin/event-switcher"
import { todaysEvent } from "@/lib/console-events"
import { asLeader, aServer } from "../helpers/console-page"
import { anEvent, FakeDoor } from "../helpers/fake-door"

// Newest first, and the latest one first within a day, as the server sends them.
const evening = anEvent("evening", "Christmas Fellowship", { startTime: "17:00:00" })
const morning = anEvent("morning", "Kids Christmas Party", { startTime: "09:00:00" })
const lastMonth = anEvent("november", "Worship Night", { day: "2026-11-27", phase: "past" })
const nextMonth = anEvent("january", "New Year Fellowship", { day: "2027-01-25", phase: "upcoming" })
const closed = { doorClosedAt: "2026-12-25T04:00:00.000Z" }

describe("which event a page opens on", () => {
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

describe("a page that's been open for a while", () => {
  const Page = () => <h1>{useChosenEvent().event?.name}</h1>
  const heading = () => screen.getByRole("heading").textContent

  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] }))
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
