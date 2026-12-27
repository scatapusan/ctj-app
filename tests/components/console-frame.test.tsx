// @vitest-environment jsdom
import { useState } from "react"
import Link from "next/link"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, screen, waitFor, within } from "@testing-library/react"

const phone = vi.hoisted(() => ({ opens: [] as string[] }))
vi.mock("@/components/public/offline/worker", () => ({ opensWithoutSignal: async (address: string) => phone.opens.includes(address) }))

let path = "/admin"
let query = ""
const push = vi.fn()
vi.mock("next/navigation", () => ({
  usePathname: () => path,
  useSearchParams: () => new URLSearchParams(query),
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}))

import { ConsoleShell } from "@/components/admin/shell"
import { Toaster } from "@/components/ui/toaster"
import { api } from "@/lib/api-client"
import { theirWeMet } from "@/lib/left-the-console"
import { heardBack } from "@/lib/signal"
import { toast } from "@/lib/toast"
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
        <Link href="/study/the-vine/lead">Lead this lesson</Link>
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
  phone.opens = []
  window.sessionStorage.clear()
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

  it("opens the lesson that's on this phone, at a house where a leader needs it", async () => {
    const went: string[] = []
    const { location } = window
    vi.stubGlobal("location", new Proxy({}, { get: (_, name) => (name === "assign" ? (address: string) => void went.push(address) : Reflect.get(location, name)) }))
    openPage()
    setOnline(false)
    const lead = screen.getByRole("link", { name: "Lead this lesson" })
    tap(lead)
    expect(await screen.findByText("No signal")).toBeInTheDocument()
    expect(went).toEqual([])

    phone.opens = ["/study/the-vine/lead"]
    tap(lead)
    await waitFor(() => expect(went).toEqual([`${location.origin}/study/the-vine/lead`]))
  })
})

describe("on the way out of the console", () => {
  it("leaves a note of where We met is, for the end of a lesson, until they sign out", async () => {
    path = "/admin/disciples/lifelines/concepcion"
    openPage()
    expect(theirWeMet()).toBe("/admin/disciples/lifelines/concepcion")
    cleanup()
    path = "/admin/studies/the-vine"
    openPage()
    expect(theirWeMet()).toBe("/admin/disciples")

    page.instead = ({ url }) => (url.endsWith("/logout") ? { status: 200, json: { ok: true } } : null)
    tap(within(tabs()).getByRole("button", { name: "More" }))
    tap(within(await screen.findByRole("dialog", { name: "More" })).getByRole("button", { name: "Sign out" }))
    await waitFor(() => expect(theirWeMet()).toBeNull())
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

  it("and a slow one have Sign out nowhere near: the corner under the thumb is something harmless", async () => {
    openPage()
    tap(within(tabs()).getByRole("button", { name: "More" }))
    const sheet = within(await screen.findByRole("dialog", { name: "More" }))
    // Two by two, so the last one is in the corner that More was tapped in.
    const last = [...sheet.getAllByRole("link"), ...sheet.getAllByRole("button")].sort((a, b) => (a.compareDocumentPosition(b) & 4 ? -1 : 1)).slice(-4)
    expect(last.map((one) => one.textContent)).toEqual(["Change my PIN", "Public site", "Sign out", "Put CTJ on your phone"])
  })

  it("on the same button counts, so a number can be tapped up quickly", () => {
    openPage()
    const pressed = vi.fn()
    const more = screen.getByRole("button", { name: "One more" })
    more.addEventListener("click", pressed)
    for (let i = 0; i < 5; i++) tap(more, { at: 300, after: QUICK })
    expect(pressed).toHaveBeenCalledTimes(5)
  })

  it("on the same button doesn't count when it says something else by then", () => {
    const pressed: string[] = []
    function Lesson() {
      const [shown, setShown] = useState(false)
      const say = shown ? "Make it this week's lesson" : "Show it on the Study page"
      return (
        <button
          type="button"
          onClick={() => {
            pressed.push(say)
            setShown(true)
          }}
        >
          {say}
        </button>
      )
    }
    asLeader(
      <ConsoleShell>
        <Lesson />
      </ConsoleShell>,
    )
    const button = screen.getByRole("button", { name: "Show it on the Study page" })
    tap(button, { at: 300 })
    expect(button).toHaveTextContent("Make it this week's lesson")
    tap(button, { at: 304, after: QUICK })
    expect(pressed).toEqual(["Show it on the Study page"])
    // Once there was time to read it, it's meant.
    tap(button, { at: 300 })
    expect(pressed).toEqual(["Show it on the Study page", "Make it this week's lesson"])
  })

  it("doesn't take back what the first one did, when Undo comes up right under the thumb", async () => {
    openPage()
    const undone = vi.fn()
    const more = screen.getByRole("button", { name: "One more" })
    more.addEventListener("click", () => toast.success("Zeke is out of Concepcion Lifeline", { action: { label: "Undo", onClick: undone } }), { once: true })
    tap(more, { at: 624 })
    const undo = await screen.findByRole("button", { name: "Undo" })
    tap(undo, { at: 628, after: QUICK })
    expect(undone).not.toHaveBeenCalled()
    tap(undo, { at: 628 })
    expect(undone).toHaveBeenCalledTimes(1)
  })
})

describe("the menu", () => {
  it("opens the big screen on the event whose door they're at, and by itself anywhere else", async () => {
    const bigScreen = () => screen.getAllByRole("link", { name: "Big screen", hidden: true }).map((link) => link.getAttribute("href"))
    path = "/admin/checkin"
    query = `?event=${NOVEMBER}`
    openPage()
    expect(bigScreen()).toEqual([`/admin/live?event=${NOVEMBER}`])
    cleanup()
    path = "/admin/attendance"
    openPage()
    expect(bigScreen()).toEqual(["/admin/live"])
    query = ""
  })
})

describe("the tab bar", () => {
  it("has labels that stop growing before they run into each other", () => {
    openPage()
    for (const label of ["Home", "Door", "People", "Disciples", "More"]) {
      // Five of them on a phone that's 360 wide, for someone whose letters are twice as big.
      expect(within(tabs()).getByText(label).closest("a, button"), label).toHaveClass("text-[min(0.75rem,15px)]")
    }
  })
})
