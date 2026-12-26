// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen, waitFor } from "@testing-library/react"

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  const subscribe = (tell: () => void) => {
    window.addEventListener("address", tell)
    return () => window.removeEventListener("address", tell)
  }
  return {
    usePathname: () => "/admin/live",
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})

import LivePage from "@/app/admin/live/page"
import { asLeader, aServer, tap, trackAddress } from "../helpers/console-page"
import { anEvent, aPerson, FakeDoor } from "../helpers/fake-door"

/** What the whole room sees, parents and pastor included. */

const CHRISTMAS = "11111111-1111-4111-8111-111111111111"
const NOVEMBER = "22222222-2222-4222-8222-222222222222"
let door: FakeDoor

const at = (minute: number) => `2026-12-25T07:${String(minute).padStart(2, "0")}:00.000Z`
const wall = () => screen.getByRole("main").textContent!
async function show(address = `/admin/live?event=${CHRISTMAS}`) {
  window.history.replaceState(null, "", address)
  asLeader(<LivePage />)
  await screen.findByText("here")
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] })
  window.localStorage.clear()
  trackAddress()
  door = new FakeDoor(anEvent(CHRISTMAS, "Christmas Fellowship"), [
    aPerson("aly", "Alyssa", "Concepcion", { nickname: "Aly" }),
    aPerson("sam", "Samuel", "Tolentino", { nickname: "Sam T" }),
    aPerson("bibi", "Bianca", "Soriano", { nickname: "Bibi" }),
    aPerson("prank", "Someone", "Else", { nickname: "Pastor Is A Loser", isNew: true }),
  ])
  door.putIn("aly", at(1))
  door.putIn("sam", at(2))
  aServer(door)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("the big screen", () => {
  it("greets whoever came in last by what they're called, and names only people who have arrived", async () => {
    await show()
    expect(wall()).toContain("Welcome, Sam T!")
    expect(wall()).toContain("Aly C.")
    expect(wall()).not.toMatch(/Bibi|Bianca|Soriano/)
    // And never a whole surname.
    expect(wall()).not.toMatch(/Concepcion|Tolentino/)
  })

  it("doesn't count or name someone who has only said they're coming", async () => {
    const answer = door.answer.bind(door)
    vi.spyOn(door, "answer").mockImplementation((...asked) => {
      const { status, json } = answer(...asked)
      const people = (json as { people?: { memberId: string }[] }).people
      people?.filter(({ memberId }) => memberId === "bibi").forEach((person) => Object.assign(person, { state: "registered", attendanceId: "row-9" }))
      return { status, json }
    })
    await show()
    expect(wall()).toContain("2here")
    expect(wall()).not.toContain("Bibi")
  })

  it("welcomes someone new without putting whatever they typed on the wall", async () => {
    door.putIn("prank", at(3))
    await show()
    expect(wall()).toContain("Welcome, new friend!")
    expect(wall()).toContain("Sam T, Aly C.")
    // Nor once somebody else has come in after them.
    door.putIn("bibi", at(4))
    await act(() => vi.advanceTimersByTimeAsync(7000))
    await waitFor(() => expect(wall()).toContain("Welcome, Bibi!"))
    expect(wall()).toContain("4here")
    expect(wall()).not.toMatch(/Loser|Someone|Pastor/)
  })

  it("keeps names hidden, also after a refresh of the page", async () => {
    await show()
    tap(screen.getByRole("button", { name: "Hide names" }))
    expect(wall()).toContain("2here")
    expect(wall()).not.toMatch(/Sam|Aly|Welcome/)
    const { search } = window.location
    cleanup()
    await show(`/admin/live${search}`)
    expect(wall()).not.toMatch(/Sam|Aly|Welcome/)
    tap(screen.getByRole("button", { name: "Show names" }))
    expect(wall()).toContain("Welcome, Sam T!")
  })

  it("left on last month's event, can be moved to today's", async () => {
    const november = new FakeDoor(anEvent(NOVEMBER, "November Fellowship", { day: "2026-11-22", phase: "past" }), [aPerson("aly", "Alyssa", "Concepcion")])
    november.putIn("aly", "2026-11-22T07:00:00.000Z")
    aServer(door, november)
    await show(`/admin/live?event=${NOVEMBER}`)
    tap(screen.getByRole("button", { name: "Christmas Fellowship is today. Show that one." }))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Christmas Fellowship")
    expect(screen.queryByRole("button", { name: /is today/ })).toBeNull()
  })
})
