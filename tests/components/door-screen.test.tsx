// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react"

vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  const subscribe = (tell: () => void) => {
    window.addEventListener("address", tell)
    return () => window.removeEventListener("address", tell)
  }
  return {
    usePathname: () => "/admin/checkin",
    useRouter: () => ({}),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})

import DoorPage from "@/app/admin/(dashboard)/checkin/page"
import { asLeader, aServer, page, sentTo, tap, trackAddress } from "../helpers/console-page"
import { anEvent, aPerson, FakeDoor } from "../helpers/fake-door"

const CHRISTMAS = "11111111-1111-4111-8111-111111111111"
const NOVEMBER = "22222222-2222-4222-8222-222222222222"
const QUICK = 150

let christmas: FakeDoor
let november: FakeDoor

const row = (name: RegExp) => screen.getAllByRole("button", { name }).find((button) => button.parentElement?.tagName === "LI")!
const isIn = (name: RegExp) => row(name).getAttribute("aria-haspopup") === "dialog"
const bars = () => [...document.querySelectorAll<HTMLElement>("[data-bars]")]
/** What a screen reader says by itself. */
const said = () => screen.getAllByRole("status").map((region) => region.textContent!.trim()).filter(Boolean)
const seconds = (n: number) => act(() => vi.advanceTimersByTimeAsync(n * 1000))

async function openDoor(address = `/admin/checkin?event=${CHRISTMAS}`) {
  window.history.replaceState(null, "", address)
  asLeader(<DoorPage />)
  await screen.findAllByRole("button", { name: /Bibi/ })
}

/** The part of a phone that jsdom doesn't have. */
function aPhoneScreen() {
  const view = Object.assign(new EventTarget(), { height: 640, scale: 1 })
  vi.stubGlobal("visualViewport", view)
  vi.stubGlobal("innerHeight", 640)
  vi.stubGlobal("matchMedia", () => ({ matches: true }))
  return {
    keyboard(up: boolean) {
      view.height = up ? 640 - 254 : 640
      act(() => void view.dispatchEvent(new Event("resize")))
    },
  }
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] })
  window.localStorage.clear()
  window.scrollTo = () => {}
  trackAddress()
  const people = () => [
    aPerson("aly", "Alyssa", "Concepcion", { nickname: "Aly" }),
    aPerson("bibi", "Bianca", "Soriano", { nickname: "Bibi" }),
    aPerson("migz", "Miguel", "Ramos", { nickname: "Migz" }),
  ]
  christmas = new FakeDoor(anEvent(CHRISTMAS, "Christmas Fellowship"), people())
  november = new FakeDoor(anEvent(NOVEMBER, "November Fellowship", { day: "2026-11-22", phase: "past" }), people())
  aServer(christmas, november)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("while a leader is typing", () => {
  it("keeps the last person's Undo in the header, off the next person's name", async () => {
    const phone = aPhoneScreen()
    await openDoor()
    tap(row(/Aly/))
    expect(bars()[0].closest("header")).toBeNull()

    phone.keyboard(true)
    expect(bars()).toHaveLength(1)
    expect(bars()[0].closest("header")).not.toBeNull()
    expect(bars()[0]).toHaveTextContent("Aly is here")

    phone.keyboard(false)
    expect(bars()[0].closest("header")).toBeNull()
  })

  it("says one thing at a time: a problem, then the person just marked, then what's waiting", async () => {
    const phone = aPhoneScreen()
    await openDoor()
    page.instead = ({ method, body }) =>
      method !== "POST" ? null : body!.memberId === "aly" ? { status: 404, json: { error: "That person is no longer on file." } } : "no signal"
    tap(row(/Aly/))
    await screen.findByRole("alert")
    tap(row(/Bibi/))
    await waitFor(() => expect(row(/Bibi/)).toHaveTextContent("Not sent yet"))
    phone.keyboard(true)
    const next = () => bars()[0]?.textContent
    expect(next()).toBe("Aly wasn't checked in. That person is no longer on file.")
    tap(screen.getByRole("button", { name: "Close this message" }))
    expect(next()).toBe("Bibi is hereNot sent yetUndo")
    tap(screen.getByRole("button", { name: "Close" }))
    expect(next()).toBe("No signal. 1 check-in is waiting on this phone.")
  })
})

describe("a quick second tap", () => {
  it("does nothing on the bar that has only just slid in", async () => {
    await openDoor()
    tap(row(/Aly/), { at: 100 })
    tap(screen.getByRole("button", { name: "Undo" }), { at: 600, after: QUICK })
    tap(screen.getByRole("button", { name: "Close" }), { at: 700, after: QUICK })
    expect(isIn(/Aly/)).toBe(true)
    // A moment later it works as usual.
    tap(screen.getByRole("button", { name: "Undo" }), { at: 600 })
    expect(isIn(/Aly/)).toBe(false)
  })

  it("doesn't undo somebody whose sheet the first one opened", async () => {
    christmas.putIn("aly")
    await openDoor()
    tap(row(/Aly/), { at: 100 })
    const sheet = await screen.findByRole("dialog", { name: /Alyssa Concepcion/ })
    const undo = within(sheet).getByRole("button", { name: /Undo check-in/ })
    tap(undo, { at: 104, after: QUICK })
    expect(sentTo("DELETE", /checkin/)).toHaveLength(0)
    expect(sheet).toBeInTheDocument()
    tap(undo, { at: 104 })
    await waitFor(() => expect(sentTo("DELETE", /checkin/)).toHaveLength(1))
  })
})

describe("a door that's open on another day's event", () => {
  it("points to today's, in one tap", async () => {
    christmas.event.startTime = null
    await openDoor(`/admin/checkin?event=${NOVEMBER}`)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("November Fellowship")
    expect(await screen.findByText("Christmas Fellowship is today.")).toBeInTheDocument()
    tap(screen.getByRole("button", { name: "Go to its door" }))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Christmas Fellowship")
    expect(window.location.search).toBe(`?event=${CHRISTMAS}`)
    expect(screen.queryByText(/is today\./)).toBeNull()
  })

  it("doesn't point to itself just after midnight", async () => {
    // The door knows it's yesterday's by now. The list of events was loaded before twelve.
    page.instead = ({ url }) => {
      if (!url.startsWith("/api/admin/checkin")) return null
      const answer = christmas.answer("GET", url, null)
      return { ...answer, json: { ...(answer.json as object), event: { ...christmas.event, phase: "past" } } }
    }
    await openDoor(`/admin/checkin?event=${CHRISTMAS}`)
    expect(await screen.findByText(/Marks are saved under that day/)).toBeInTheDocument()
    expect(screen.queryByText(/is today\./)).toBeNull()
  })

  it("doesn't point to an event that's hidden", async () => {
    christmas.event.visible = false
    await openDoor(`/admin/checkin?event=${NOVEMBER}`)
    await seconds(1)
    expect(screen.queryByText(/is today\./)).toBeNull()
  })
})

describe("for someone who can't see the results", () => {
  it("says how many match, who the only one is, and when there's nobody", async () => {
    christmas.putIn("migz")
    await openDoor()
    const type = (value: string) => fireEvent.change(screen.getByRole("searchbox"), { target: { value } })
    type("ra") // Ramos
    expect(said()).toContain("1 match: Miguel Ramos, already here")
    type("bib")
    expect(said()).toContain("1 match: Bianca Soriano")
    type("zzzz")
    expect(said()).toContain("Nobody called zzzz")
    type("")
    expect(said()).toEqual([])
  })

  it("says that a check-in is waiting", async () => {
    await openDoor()
    page.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    tap(row(/Aly/))
    await waitFor(() => expect(said()).toContain("1 check-in is waiting on this phone."))
    expect(said()).toContain("Aly is here")
  })
})

describe("a door another leader has closed", () => {
  it("says so here too, and shows their number before this one replaces it", async () => {
    christmas.putIn("aly")
    await openDoor()
    expect(screen.getAllByRole("button", { name: "Close the door" })).not.toHaveLength(0)
    Object.assign(christmas.event, { headcount: 7, doorClosedAt: "2026-12-25T12:30:00.000Z", doorClosedBy: "Paolo" })
    await seconds(13)
    expect(await screen.findByText(/^Closed by Paolo/)).toHaveTextContent("7 in the room")
    expect(screen.queryByRole("button", { name: "Close the door" })).toBeNull()

    tap(screen.getAllByRole("button", { name: "See how it went" })[0])
    tap(await screen.findByRole("button", { name: "Change the count" }))
    expect(await screen.findByRole("dialog")).toHaveAccessibleDescription(/Paolo counted 7\.$/)
    expect(screen.getByLabelText("People in the room")).toHaveValue("7")
  })
})
