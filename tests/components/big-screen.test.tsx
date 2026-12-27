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

import { noteDoor } from "@/components/admin/door/last-door"
import { BigScreen } from "@/components/admin/live/big-screen"
import { CloseTheRest } from "@/components/admin/live/close-the-rest"
import { asLeader, aServer, tap, trackAddress } from "../helpers/console-page"
import { addDays, manilaDay } from "@/lib/manila"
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
    // No time on file, so it can't know whether people are there yet.
    door.event.startTime = null
    aServer(door, november)
    await show(`/admin/live?event=${NOVEMBER}`)
    tap(screen.getByRole("button", { name: "Christmas Fellowship is today. Show that one." }))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Christmas Fellowship")
    expect(screen.queryByRole("button", { name: /is today/ })).toBeNull()
  })
})

describe("left alone since the morning", () => {
  it("goes on to the evening's event once its doors are open, because people scan what's on it", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("16:30:00") })
    const training = new FakeDoor(anEvent(NOVEMBER, "Morning Training", { startTime: "10:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    training.putIn("aly", clock("10:05:00").toISOString())
    Object.assign(door.event, { name: "Evening Worship", startTime: "18:00:00" })
    aServer(door, training)
    await show(`/admin/live?event=${NOVEMBER}`)
    const heading = () => screen.getByRole("heading", { level: 1 }).textContent
    expect(heading()).toBe("Morning Training")
    expect(screen.getByRole("button", { name: "Evening Worship is today. Show that one." })).toBeInTheDocument()
    // It slept in between, and the clock that counts how long it's been stood still.
    vi.setSystemTime(clock("16:59:00"))
    await act(() => vi.advanceTimersByTimeAsync(31_000))
    expect(heading()).toBe("Morning Training")
    await act(() => vi.advanceTimersByTimeAsync(60_000))
    expect(heading()).toBe("Evening Worship")
    expect(window.location.search).toBe(`?event=${CHRISTMAS}`)
  })

  it("goes by the server's clock, on a laptop that's eight hours ahead", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("17:10:00") })
    const training = new FakeDoor(anEvent(NOVEMBER, "Morning Training", { startTime: "09:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    training.putIn("aly", clock("09:05:00").toISOString())
    Object.assign(door.event, { name: "Evening Worship", startTime: "18:00:00" })
    aServer(door, training)
    const answers = globalThis.fetch
    const began = performance.now()
    // It's ten past nine in the morning.
    const really = () => clock("09:10:00").getTime() + performance.now() - began
    vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
      const reply = await answers(url, options)
      return url === "/api/admin/events" ? Response.json({ ...(await reply.json()), now: really() }) : url === "/api/now" ? Response.json({ now: really() }) : reply
    })
    await show("/admin/live")
    const heading = () => screen.getByRole("heading", { level: 1 }).textContent
    expect(heading()).toBe("Morning Training")
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(heading()).toBe("Morning Training")
    // And when somebody puts it right, no time has passed.
    vi.setSystemTime(clock("09:12:00"))
    await act(() => vi.advanceTimersByTimeAsync(61_000))
    expect(heading()).toBe("Morning Training")
    expect(screen.queryByRole("button", { name: /Show that one/ })).toBeNull()
  })

  it("can be put on either of two that are on at once, because it has no other way to choose", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("15:30:00") })
    const youth = new FakeDoor(anEvent(NOVEMBER, "Youth Fellowship", { startTime: "15:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    youth.putIn("aly", clock("15:05:00").toISOString())
    Object.assign(door.event, { name: "YA Fellowship", startTime: "16:00:00" })
    aServer(door, youth)
    await show("/admin/live")
    const heading = () => screen.getByRole("heading", { level: 1 }).textContent
    expect(heading()).toBe("YA Fellowship")
    tap(await screen.findByRole("button", { name: "Youth Fellowship is on right now. Show that one." }))
    await waitFor(() => expect(heading()).toBe("Youth Fellowship"))
    expect(await screen.findByRole("button", { name: "YA Fellowship is on right now. Show that one." })).toBeInTheDocument()
  })

  it("opens on the one whose door is open in this browser, but not on last week's", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("15:30:00") })
    const youth = new FakeDoor(anEvent(NOVEMBER, "Youth Fellowship", { startTime: "15:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    youth.putIn("aly", clock("15:05:00").toISOString())
    Object.assign(door.event, { name: "YA Fellowship", startTime: "16:00:00" })
    const heading = () => screen.getByRole("heading", { level: 1 }).textContent
    noteDoor(NOVEMBER)
    aServer(door, youth)
    await show("/admin/live")
    expect(heading()).toBe("Youth Fellowship")
    cleanup()
    Object.assign(youth.event, { day: addDays(manilaDay(), -7) })
    aServer(door, youth)
    await show("/admin/live")
    expect(heading()).toBe("YA Fellowship")
  })

  it("names another one that's on, also when it shows one that hasn't begun", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("10:30:00") })
    const training = new FakeDoor(anEvent(NOVEMBER, "Morning Training", { startTime: "10:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    Object.assign(door.event, { name: "Evening Worship", startTime: "18:00:00" })
    aServer(door, training)
    await show(`/admin/live?event=${CHRISTMAS}`)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Evening Worship")
    expect(await screen.findByRole("button", { name: "Morning Training is on right now. Show that one." })).toBeInTheDocument()
  })

  it("goes by the door, and names the other one, when neither has a time", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("19:30:00") })
    const youth = new FakeDoor(anEvent(NOVEMBER, "Youth Night", { startTime: null }), [aPerson("aly", "Alyssa", "Concepcion")])
    youth.putIn("aly", clock("19:20:00").toISOString())
    Object.assign(door.event, { name: "Young Adults Night", startTime: null })
    for (const [atTheDoor, other] of [[youth, door], [door, youth]]) {
      noteDoor(atTheDoor.event.id)
      aServer(door, youth)
      await show("/admin/live")
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(atTheDoor.event.name)
      expect(await screen.findByRole("button", { name: `${other.event.name} is today. Show that one.` })).toBeInTheDocument()
      cleanup()
    }
  })

  it("is set up for the evening's event in the morning, when that one's door was opened here", async () => {
    const clock = (time: string) => new Date(`${manilaDay()}T${time}+08:00`)
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"], now: clock("09:00:00") })
    const evening = new FakeDoor(anEvent(NOVEMBER, "Evening Worship", { startTime: "18:00:00" }), [aPerson("aly", "Alyssa", "Concepcion")])
    evening.putIn("aly", clock("08:59:00").toISOString())
    Object.assign(door.event, { name: "Afternoon Games", startTime: "14:00:00" })
    noteDoor(NOVEMBER)
    aServer(door, evening)
    await show("/admin/live")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Evening Worship")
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

describe("beside the rest of the console", () => {
  /** Whether everything else is closed in this browser, as the server knows it. */
  let closed: boolean
  const reload = vi.fn()
  const goTo = vi.fn()
  const asked = vi.fn()
  beforeEach(() => {
    closed = true
    for (const one of [reload, goTo, asked]) one.mockReset()
    const answers = globalThis.fetch
    vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
      if (url.startsWith("/api/admin/me")) return new Response(JSON.stringify({ authenticated: true, screen: closed }))
      if (url !== "/api/admin/screen") return answers(url, options)
      asked()
      closed = true
      return new Response(JSON.stringify({ ok: true }))
    })
  })
  const at = (pathname: string) => vi.stubGlobal("location", { ...window.location, pathname, reload, assign: goTo })
  const comesIntoView = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))
  /** Somebody types a PIN in another tab, or opened this one again with Back. */
  const opened = () => void (closed = false)

  it("closes the rest again whenever it comes into view, because a PIN may have been typed in between", async () => {
    await show()
    expect(asked).not.toHaveBeenCalled()
    opened()
    await comesIntoView()
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(1))
    // The other tabs hear of it.
    expect(window.localStorage.getItem("ctj-big-screen")).toMatch(/^\d+$/)
    cleanup()
    // Back brings it up from the browser's memory, without asking the server for the page.
    opened()
    await show()
    await waitFor(() => expect(asked).toHaveBeenCalledTimes(2))
  })

  it("lets a leader work on the laptop beside the projector, until nobody has for five minutes", async () => {
    await show()
    opened()
    window.localStorage.setItem("ctj-console-used", String(Date.now()))
    await act(() => vi.advanceTimersByTimeAsync(31_000))
    expect(asked).not.toHaveBeenCalled()
    window.localStorage.setItem("ctj-console-used", String(Date.now() - 6 * 60_000))
    await act(() => vi.advanceTimersByTimeAsync(31_000))
    expect(asked).toHaveBeenCalledTimes(1)
  })

  it("tells the others also when it's closed already, because My page may have been opened since", async () => {
    await show()
    window.localStorage.removeItem("ctj-big-screen")
    await comesIntoView()
    await waitFor(() => expect(window.localStorage.getItem("ctj-big-screen")).toMatch(/^\d+$/))
    expect(asked).not.toHaveBeenCalled()
  })

  it("closes it before Close leads anywhere", async () => {
    await show()
    at("/admin/live")
    opened()
    tap(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/admin"))
    expect([asked.mock.calls.length, closed]).toEqual([1, true])
  })

  it("stays up when Close couldn't close it, or everything would be open for whoever tapped it", async () => {
    await show()
    at("/admin/live")
    opened()
    const answers = globalThis.fetch
    let signal = false
    vi.stubGlobal("fetch", async (url: string, options?: RequestInit) => {
      if (url === "/api/admin/screen" && !signal) throw new TypeError("Failed to fetch")
      return answers(url, options)
    })
    tap(screen.getByRole("button", { name: "Close" }))
    expect(await screen.findByText(/No signal, so it stays open/)).toBeInTheDocument()
    expect(goTo).not.toHaveBeenCalled()
    signal = true
    tap(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/admin"))
    expect(closed).toBe(true)
  })

  it("makes a tab that was open already load itself again, and notes when the console was last used", () => {
    at("/admin/members/kyla")
    asLeader(<p>Kyla&apos;s address</p>)
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "something-else", newValue: "1" })))
    expect(reload).not.toHaveBeenCalled()
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-big-screen", newValue: "1" })))
    expect(reload).toHaveBeenCalledTimes(1)
    act(() => void window.dispatchEvent(new MouseEvent("pointerdown")))
    expect(window.localStorage.getItem("ctj-console-used")).toMatch(/^\d+$/)
  })
})
