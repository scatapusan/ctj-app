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

import { BigScreen } from "@/components/admin/live/big-screen"
import { CloseTheRest } from "@/components/admin/live/close-the-rest"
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
  asLeader(<BigScreen origin="https://ctj.example" />)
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

describe("before it opens", () => {
  it("everything else in this browser closes, and only then is the page loaded afresh", async () => {
    const reload = vi.fn()
    vi.stubGlobal("location", { ...window.location, reload })
    let answer = () => new Response(JSON.stringify({ error: "The app isn't working right now." }), { status: 503 })
    const fetch = vi.fn(async (url: string) => (url === "/api/admin/screen" ? answer() : new Response(JSON.stringify({ authenticated: true }))))
    vi.stubGlobal("fetch", fetch)
    asLeader(<CloseTheRest />)
    expect(await screen.findByText("The app isn't working right now.")).toBeInTheDocument()
    expect(reload).not.toHaveBeenCalled()
    answer = () => new Response(JSON.stringify({ ok: true }))
    tap(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(fetch).toHaveBeenCalledWith("/api/admin/screen", expect.objectContaining({ method: "POST" }))
  })
})

it("a tab that was open already loads itself again, and the screen itself doesn't", () => {
  const reload = vi.fn()
  for (const [pathname, times] of [["/admin/members/kyla", 1], ["/admin/live", 0]] as const) {
    vi.stubGlobal("location", { ...window.location, pathname, reload })
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ authenticated: true }))))
    asLeader(<p>Kyla&apos;s address</p>)
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "1" })))
    expect(reload).not.toHaveBeenCalled()
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-big-screen", newValue: "1" })))
    expect(reload).toHaveBeenCalledTimes(times)
    reload.mockClear()
    cleanup()
  }
})
