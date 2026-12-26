// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"

let path = "/admin"
const push = vi.fn()
vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}))

import { ConsoleShell } from "@/components/admin/shell"
import { Toaster } from "@/components/ui/toaster"
import { api } from "@/lib/api-client"
import { heardBack } from "@/lib/signal"
import { asLeader, aServer, page, sentTo, tap } from "../helpers/console-page"
import { anEvent, aPerson, FakeDoor } from "../helpers/fake-door"

/** The part of the console that's the same on every page: the menus, and what the door left behind. */

const NOVEMBER = "22222222-2222-4222-8222-222222222222"
const QUICK = 150
let november: FakeDoor

const seconds = (n: number) => act(() => vi.advanceTimersByTimeAsync(n * 1000))
const left = (taps: object) => window.localStorage.setItem(`ctj-door-${NOVEMBER}`, JSON.stringify(taps))
const tabs = () => screen.getAllByRole("navigation").at(-1)!
function setOnline(online: boolean) {
  vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(online)
  act(() => void window.dispatchEvent(new Event(online ? "online" : "offline")))
}
const openPage = () =>
  asLeader(
    <>
      <ConsoleShell>
        <button type="button">One more</button>
      </ConsoleShell>
      <Toaster />
    </>,
  )

// Toasts can be swiped away, which jsdom has no idea about.
Element.prototype.setPointerCapture = () => {}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] })
  window.localStorage.clear()
  path = "/admin"
  november = new FakeDoor(anEvent(NOVEMBER, "November Fellowship", { day: "2026-11-22", phase: "past" }), [aPerson("kyle", "Kyle", "Navarro"), aPerson("migz", "Miguel", "Ramos")])
  aServer(november)
})
afterEach(() => {
  cleanup()
  push.mockReset()
  act(() => heardBack(true))
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("check-ins a door left on this phone", () => {
  const kyle = "2026-11-22T07:00:00.000Z"
  const migz = "2026-11-22T07:01:00.000Z"

  it("go out from any page, with the event and the time they were tapped", async () => {
    left({ kyle, migz })
    openPage()
    await waitFor(() => expect(sentTo("POST", /checkin$/)).toHaveLength(2))
    expect(sentTo("POST", /checkin$/).map(({ body }) => body)).toEqual([
      { eventId: NOVEMBER, memberId: "kyle", tappedAt: kyle },
      { eventId: NOVEMBER, memberId: "migz", tappedAt: migz },
    ])
    await waitFor(() => expect(window.localStorage).toHaveLength(0))
    expect(screen.queryByText(/waiting on this phone/)).toBeNull()
  })

  it("are mentioned while they wait, and go by themselves when there's signal", async () => {
    left({ kyle, migz })
    page.instead = () => "no signal"
    openPage()
    expect(await screen.findByText("2 check-ins are waiting on this phone. They go by themselves when there's signal.")).toBeInTheDocument()
    await seconds(5)
    expect(november.rows.size).toBe(0)

    page.instead = () => null
    await seconds(30)
    expect([...november.rows.keys()].sort()).toEqual(["kyle", "migz"])
    await waitFor(() => expect(screen.queryByText(/waiting on this phone/)).toBeNull())
  })

  it("are sent the moment the signal comes back", async () => {
    left({ kyle: { undo: kyle } })
    november.putIn("kyle", kyle)
    page.instead = () => "no signal"
    openPage()
    expect(await screen.findByText("1 undo is waiting on this phone. It goes by itself when there's signal.")).toBeInTheDocument()
    await seconds(2)
    page.instead = () => null
    setOnline(true)
    await waitFor(() => expect(november.rows.size).toBe(0))
    expect(window.localStorage).toHaveLength(0)
  })
})

describe("without signal", () => {
  it("a slip onto the tab bar stays on the page and says why", async () => {
    path = "/admin/checkin"
    openPage()
    setOnline(false)
    const home = within(tabs()).getByRole("link", { name: "Home" })
    const left = vi.fn()
    home.addEventListener("click", (event) => left(event.defaultPrevented))
    tap(home)
    expect(left).toHaveBeenCalledWith(true)
    expect(await screen.findByText("No signal")).toBeInTheDocument()
    expect(screen.getByText("The door still works. Other pages open when it's back.")).toBeInTheDocument()
  })

  it("Back on an Android says the same, and only at the door", async () => {
    const watchers: EventTarget[] = []
    vi.stubGlobal("CloseWatcher", class extends EventTarget {
      constructor() {
        super()
        watchers.push(this)
      }
      destroy() {
        watchers.splice(watchers.indexOf(this), 1)
      }
    })
    path = "/admin/checkin"
    openPage()
    expect(watchers).toHaveLength(0)
    setOnline(false)
    expect(watchers).toHaveLength(1)
    act(() => void watchers.pop()!.dispatchEvent(new Event("close")))
    expect(await screen.findByText("The door still works. Other pages open when it's back.")).toBeInTheDocument()
    // And the next press too.
    expect(watchers).toHaveLength(1)
    setOnline(true)
    expect(watchers).toHaveLength(0)
  })

  it("counts Wi-Fi that has no internet behind it, until something gets through again", async () => {
    path = "/admin/checkin"
    openPage()
    page.instead = () => "no signal"
    await act(() => api("/api/admin/checkin", { method: "POST" }).catch(() => {}))
    expect(window.navigator.onLine).toBe(true)

    const home = within(tabs()).getByRole("link", { name: "Home" })
    const swapped = vi.fn()
    home.addEventListener("click", (event) => swapped(!event.defaultPrevented))
    tap(home)
    expect(await screen.findByText("The door still works. Other pages open when it's back.")).toBeInTheDocument()
    expect(swapped).toHaveBeenLastCalledWith(false)
    expect(push).not.toHaveBeenCalled()

    // It's back, and nothing on this page has noticed yet.
    page.instead = () => null
    tap(home)
    await waitFor(() => expect(push).toHaveBeenCalledWith("/admin"))
    tap(home)
    expect(swapped).toHaveBeenLastCalledWith(true)
  })

  it("doesn't promise a door on the other pages", async () => {
    openPage()
    setOnline(false)
    tap(within(tabs()).getByRole("link", { name: "People" }))
    expect(await screen.findByText("You can stay on this page. Other pages open when it's back.")).toBeInTheDocument()
  })
})

describe("a quick second tap", () => {
  it("on More doesn't sign the leader out", async () => {
    openPage()
    tap(within(tabs()).getByRole("button", { name: "More" }), { at: 700 })
    const signOut = within(await screen.findByRole("dialog", { name: "More" })).getByRole("button", { name: "Sign out" })
    tap(signOut, { at: 704, after: QUICK })
    expect(sentTo("POST", /logout$/)).toHaveLength(0)
    tap(signOut, { at: 704 })
    await waitFor(() => expect(sentTo("POST", /logout$/)).toHaveLength(1))
  })

  it("on the same button counts, so a number can be tapped up quickly", () => {
    openPage()
    const pressed = vi.fn()
    const more = screen.getByRole("button", { name: "One more" })
    more.addEventListener("click", pressed)
    for (let i = 0; i < 5; i++) tap(more, { at: 300, after: QUICK })
    expect(pressed).toHaveBeenCalledTimes(5)
  })
})
