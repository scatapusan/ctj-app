// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from "@testing-library/react"

/** The address bar, as Next would report it after history.replaceState. */
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  const subscribe = (tell: () => void) => {
    window.addEventListener("address", tell)
    return () => window.removeEventListener("address", tell)
  }
  return {
    usePathname: () => "/admin/checkin",
    useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search)),
  }
})

import DoorPage from "@/app/admin/(dashboard)/checkin/page"
import { ConsoleProvider } from "@/components/admin/console"
import type { ConsoleEvent, DoorPerson } from "@/lib/api-types"
import { clockTime, manilaDay } from "@/lib/manila"

/**
 * The door queue.
 *
 * Marking stays ONE tap, with nothing asked: there are forty of them and people
 * are waiting. What makes that safe is that every tap can be taken back at once,
 * that no row moves or gets marked by a second tap, and that a tap made without
 * signal isn't lost.
 */

const today = manilaDay()
const CHRISTMAS = "11111111-1111-4111-8111-111111111111"
const NOVEMBER = "22222222-2222-4222-8222-222222222222"

const anEvent = (id: string, name: string, more: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  id, name, description: null, day: today, startTime: null, location: null, mode: "checkin", visible: true,
  phase: "today", attended: 0, registered: 0, headcount: null, doorClosedAt: null, doorClosedBy: null, complete: false, studyId: null, passage: null,
  ...more,
})
const EVENTS = [anEvent(CHRISTMAS, "Christmas Fellowship"), anEvent(NOVEMBER, "November Fellowship", { day: "2026-11-22", phase: "past" })]

const aPerson = (memberId: string, firstName: string, lastName: string, more: Partial<DoorPerson> = {}): DoorPerson => ({
  memberId, firstName, lastName, attendanceId: null, nickname: null, photoUrl: null, group: "youth", core: false, isNew: false,
  state: "none", attendedAt: null, lastSeen: null, recent: true, birthday: false, retreat: null,
  ...more,
})
const PRESENT = { state: "attended", attendanceId: "row-ana", attendedAt: "2026-12-25T06:05:00.000Z" } as const

let people: Record<string, DoorPerson[]>
let calls: { method: string; url: string; body: Record<string, unknown> | null }[]
/** Answer one request differently: a response, a promise to wait for, or an error for no signal. */
let intercept: (method: string, url: string) => Response | Promise<Response> | null

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })
const noSignal = () => Promise.reject(new TypeError("Failed to fetch"))

function server(method: string, url: string, body: Record<string, unknown> | null): Response {
  const query = new URL(url, "http://door.test").searchParams
  if (url.startsWith("/api/admin/me")) return json({ authenticated: true })
  if (url.startsWith("/api/admin/events")) return json({ today, now: Date.now(), events: EVENTS, hasDetails: true })
  if (method === "GET") {
    const eventId = query.get("eventId")!
    const list = people[eventId]
    const now = new Date().toISOString()
    if (query.get("light")) {
      const marks = list.filter((p) => p.state !== "none").map(({ memberId, attendanceId, state, attendedAt }) => ({ memberId, attendanceId, state, attendedAt }))
      return json({ marks, headcount: null, doorClosedAt: null, doorClosedBy: null, now })
    }
    return json({ event: EVENTS.find((event) => event.id === eventId), people: list, canSaveHeadcount: true, now })
  }
  if (method === "POST") {
    const person = people[body!.eventId as string].find((one) => one.memberId === body!.memberId)!
    const already = person.state === "attended"
    if (!already) Object.assign(person, { state: "attended", attendanceId: `row-${person.memberId}`, attendedAt: "2026-12-25T06:31:00.000Z" })
    return json({ ok: true, already, attendanceId: person.attendanceId, attendedAt: person.attendedAt })
  }
  const person = Object.values(people).flat().find((one) => one.attendanceId === query.get("attendanceId"))
  if (person) Object.assign(person, { state: "none", attendanceId: null, attendedAt: null })
  return json({ ok: true, state: "none" })
}

const marksSent = () => calls.filter(({ method }) => method === "POST")
const undosSent = () => calls.filter(({ method }) => method === "DELETE")

async function openDoor(address = "/admin/checkin") {
  window.history.replaceState(null, "", address)
  render(
    <ConsoleProvider leader={{ memberId: "leader", email: "core@example.com", role: "core" }}>
      <DoorPage />
    </ConsoleProvider>,
  )
  await screen.findByRole("button", { name: /Trisha/ })
}

/**
 * Someone's row. Whoever is in is also listed under "Here already", folded away,
 * so this takes the one in its usual place first.
 */
const row = (name: RegExp) => {
  const rows = screen.getAllByRole("button", { name })
  return rows.find((button) => !button.closest("details")) ?? rows[0]
}
/** Every person on screen, top to bottom. Folded or not, "Here already" is left out. */
const order = () =>
  screen.getAllByRole("button").filter((button) => button.parentElement?.tagName === "LI" && !button.closest("details")).map((button) => button.textContent!.match(/^\w+/)![0])
/** A thumb, somewhere on the glass. Each tap lands in its own place, a second after the last one, unless told otherwise. */
let spot = 0
let clock = 0
const QUICK = 150
function tap(element: Element, at = (spot += 100), after = 1000) {
  const click = createEvent.click(element, { clientX: at, clientY: at, detail: 1 })
  Object.defineProperty(click, "timeStamp", { value: (clock += after) })
  fireEvent(element, click)
}
const isHere = (name: RegExp) => expect(row(name)).toHaveTextContent(/Here since/)
const isNotHere = (name: RegExp) => expect(row(name)).not.toHaveAttribute("aria-haspopup")
/** A few more seconds go by. */
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] })
  window.localStorage.clear()
  window.scrollTo = () => {}
  const replace = window.History.prototype.replaceState
  vi.spyOn(window.history, "replaceState").mockImplementation((...args) => {
    replace.apply(window.history, args)
    window.dispatchEvent(new Event("address"))
  })
  spot = 0
  calls = []
  intercept = () => null
  people = {
    [CHRISTMAS]: [
      aPerson("ana", "Ana", "Reyes", PRESENT),
      aPerson("bea", "Bernadette", "Villanueva-Concepcion", { nickname: "Bea", attendanceId: null }),
      aPerson("migz", "Miguel", "Ramos", { nickname: "Migz", lastSeen: { name: "August", day: "2026-08-30" } }),
      aPerson("trisha", "Trisha", "Lim"),
    ],
    [NOVEMBER]: [aPerson("kyle", "Kyle", "Navarro"), aPerson("migz", "Miguel", "Ramos", { nickname: "Migz" })],
  }
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : null
      calls.push({ method, url, body })
      return Promise.resolve(intercept(method, url) ?? server(method, url, body))
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("marking someone", () => {
  it("takes one tap, asks nothing, and says which event and which person", async () => {
    await openDoor()
    tap(row(/Migz/))
    isHere(/Migz/)
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() => expect(marksSent()).toHaveLength(1))
    expect(marksSent()[0].body).toMatchObject({ eventId: CHRISTMAS, memberId: "migz" })
  })

  it("leaves the row where it was, before and after a refresh", async () => {
    await openDoor()
    expect(order()).toEqual(["Bea", "Migz", "Trisha"])
    tap(row(/Migz/))
    expect(order()).toEqual(["Bea", "Migz", "Trisha"])
    await wait(13_000)
    expect(order()).toEqual(["Bea", "Migz", "Trisha"])
  })

  it("ignores a second quick tap in the same place, whatever is there by then", async () => {
    await openDoor()
    tap(row(/Migz/), 300)
    tap(row(/Migz/), 304, QUICK)
    expect(screen.queryByRole("dialog")).toBeNull()
    tap(screen.getByRole("button", { name: "Undo" }), 306, QUICK)
    tap(row(/Bea/), 300, QUICK)
    isHere(/Migz/)
    isNotHere(/Bea/)
    expect(marksSent()).toHaveLength(1)
    expect(undosSent()).toHaveLength(0)
  })

  it("marks five friends in a row without waiting for any of them", async () => {
    intercept = (method) => (method === "POST" ? new Promise(() => {}) : null)
    await openDoor()
    for (const name of [/Bea/, /Migz/, /Trisha/]) tap(row(name), undefined, QUICK)
    for (const name of [/Bea/, /Migz/, /Trisha/]) isHere(name)
    expect(marksSent()).toHaveLength(3)
  })

  it("marks the only match on Enter, and leaves the search ready for the next name", async () => {
    await openDoor()
    const search = screen.getByRole<HTMLInputElement>("searchbox")
    fireEvent.change(search, { target: { value: "mig" } })
    fireEvent.keyDown(search, { key: "Enter" })
    isHere(/Migz/)
    expect(search).toHaveFocus()
    expect([search.value, search.selectionStart, search.selectionEnd]).toEqual(["mig", 0, 3])
  })

  it("offers to add someone who isn't on file, with the name already typed", async () => {
    await openDoor()
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "juan dela cruz" } })
    tap(screen.getByRole("button", { name: "Add as a new face" }))
    expect(screen.getByLabelText("First name")).toHaveValue("Juan")
    expect(screen.getByLabelText("Last name")).toHaveValue("Dela Cruz")
  })
})

describe("taking it back", () => {
  it("undoes from the bar without asking, and names the exact mark it is undoing", async () => {
    await openDoor()
    tap(row(/Migz/))
    await waitFor(() => expect(marksSent()).toHaveLength(1))
    await wait(50)
    tap(screen.getByRole("button", { name: "Undo" }))
    isNotHere(/Migz/)
    expect(screen.queryByRole("dialog")).toBeNull()
    await waitFor(() => expect(undosSent()).toHaveLength(1))
    const sent = new URL(undosSent()[0].url, "http://door.test").searchParams
    expect(sent.get("attendanceId")).toBe("row-migz")
    expect(sent.get("attendedAt")).toBe("2026-12-25T06:31:00.000Z")
  })

  it("waits for the mark to land when Undo comes first", async () => {
    let land = () => {}
    intercept = (method, url) =>
      method === "POST" ? new Promise((resolve) => (land = () => resolve(server(method, url, { eventId: CHRISTMAS, memberId: "migz" })))) : null
    await openDoor()
    tap(row(/Migz/))
    tap(screen.getByRole("button", { name: "Undo" }))
    isNotHere(/Migz/)
    expect(undosSent()).toHaveLength(0)
    land()
    await waitFor(() => expect(undosSent()).toHaveLength(1))
    await wait(50)
    isNotHere(/Migz/)
    expect(people[CHRISTMAS].find((one) => one.memberId === "migz")!.state).toBe("none")
  })

  it("doesn't undo someone who is already in just because their row was tapped", async () => {
    await openDoor()
    tap(row(/Ana/))
    const sheet = await screen.findByRole("dialog", { name: "Ana Reyes" })
    expect(sheet).toHaveTextContent(`Here since ${clockTime(PRESENT.attendedAt)}`)
    expect(undosSent()).toHaveLength(0)
    tap(within(sheet).getByRole("button", { name: /Undo check-in/ }))
    await waitFor(() => expect(undosSent()).toHaveLength(1))
    expect(undosSent()[0].url).toContain("attendanceId=row-ana")
    await waitFor(() => isNotHere(/Ana/))
  })

  it("keeps a mark another leader made since, and passes on the server's words", async () => {
    const words = "Another leader marked them after you did, so their mark was kept."
    intercept = (method) => (method === "DELETE" ? json({ error: words }, 409) : null)
    await openDoor()
    tap(row(/Migz/))
    await wait(50)
    tap(screen.getByRole("button", { name: "Undo" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(words)
    isHere(/Migz/)
  })

  it("offers no Undo for someone who turned out to be in already", async () => {
    await openDoor()
    Object.assign(people[CHRISTMAS][2], { state: "attended", attendanceId: "row-migz", attendedAt: "2026-12-25T06:10:00.000Z" })
    tap(row(/Migz/))
    expect(await screen.findByText("Migz was already in")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })
})

describe("weak signal", () => {
  it("keeps a mark made with no signal, says it is waiting, and sends it once when signal returns", async () => {
    await openDoor()
    intercept = noSignal
    tap(row(/Migz/))
    await waitFor(() => expect(row(/Migz/)).toHaveTextContent("Not sent yet"))
    expect(screen.getByText("No signal. 1 check-in is waiting on this phone.")).toBeInTheDocument()
    // Ids and times only: names of children don't stay behind on a leader's phone.
    const kept = window.localStorage.getItem(`ctj-door-${CHRISTMAS}`)!
    expect(JSON.parse(kept)).toEqual({ migz: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) })
    const tappedAt = JSON.parse(kept).migz

    intercept = () => null
    calls = []
    act(() => void window.dispatchEvent(new Event("online")))
    await waitFor(() => expect(row(/Migz/)).toHaveTextContent("Here since"))
    await wait(20_000)
    expect(marksSent()).toHaveLength(1)
    // Saved under when they arrived, not when the signal came back.
    expect(marksSent()[0].body).toMatchObject({ memberId: "migz", tappedAt })
    expect(window.localStorage.getItem(`ctj-door-${CHRISTMAS}`)).toBeNull()
    expect(screen.queryByText(/waiting on this phone/)).toBeNull()
  })

  it("sends what an earlier visit left behind", async () => {
    const tappedAt = "2026-12-25T06:01:00.000Z"
    window.localStorage.setItem(`ctj-door-${CHRISTMAS}`, JSON.stringify({ migz: tappedAt }))
    await openDoor()
    await waitFor(() => expect(marksSent()).toHaveLength(1))
    expect(marksSent()[0].body).toEqual({ eventId: CHRISTMAS, memberId: "migz", tappedAt })
    await waitFor(() => expect(window.localStorage.getItem(`ctj-door-${CHRISTMAS}`)).toBeNull())
  })

  it("drops a mark that was never sent when it is undone", async () => {
    await openDoor()
    intercept = noSignal
    tap(row(/Migz/))
    await waitFor(() => expect(row(/Migz/)).toHaveTextContent("Not sent yet"))
    tap(screen.getByRole("button", { name: "Undo" }))
    isNotHere(/Migz/)
    intercept = () => null
    calls = []
    await wait(20_000)
    expect(marksSent()).toHaveLength(0)
    expect(undosSent()).toHaveLength(0)
  })

  it("puts the row back and says why when the server refuses", async () => {
    intercept = (method) => (method === "POST" ? json({ error: "That person is no longer on file." }, 404) : null)
    await openDoor()
    tap(row(/Migz/))
    isHere(/Migz/)
    expect(await screen.findByRole("alert")).toHaveTextContent("Migz wasn't checked in. That person is no longer on file.")
    isNotHere(/Migz/)
  })
})

describe("keeping up with everyone else", () => {
  it("shows another leader's mark in place", async () => {
    await openDoor()
    Object.assign(people[CHRISTMAS][3], { state: "attended", attendanceId: "row-trisha", attendedAt: "2026-12-25T06:20:00.000Z" })
    await wait(13_000)
    await waitFor(() => expect(row(/Trisha/)).toHaveTextContent("Here since"))
    expect(order()).toEqual(["Bea", "Migz", "Trisha"])
  })

  it("doesn't let a refresh wipe out a mark that is still being sent", async () => {
    intercept = (method) => (method === "POST" ? new Promise(() => {}) : null)
    await openDoor()
    tap(row(/Migz/))
    await wait(13_000)
    expect(calls.some(({ url }) => url.includes("light=1"))).toBe(true)
    isHere(/Migz/)
  })

  it("ignores what a refresh says about someone marked after it was asked for", async () => {
    let answer = () => {}
    intercept = (_method, url) => {
      if (!url.includes("light=1")) return null
      const before = server("GET", url, null)
      return new Promise((resolve) => (answer = () => resolve(before)))
    }
    await openDoor()
    await wait(12_500)
    tap(row(/Migz/))
    await wait(100)
    answer()
    await wait(100)
    isHere(/Migz/)
  })

  it("loads the list again when someone new has checked in", async () => {
    await openDoor()
    people[CHRISTMAS].push(aPerson("kim", "Kim", "Uy", { isNew: true, state: "attended", attendanceId: "row-kim", attendedAt: "2026-12-25T06:25:00.000Z" }))
    await wait(13_000)
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "kim" } })
    isHere(/Kim/)
  })

  it("never shows a slow reply for one event under another", async () => {
    let late = () => {}
    intercept = (_method, url) => {
      if (!url.includes(`eventId=${NOVEMBER}`)) return null
      return new Promise((resolve) => (late = () => resolve(server("GET", url, null))))
    }
    await openDoor()
    tap(screen.getByRole("button", { name: "Change event" }))
    tap(await screen.findByRole("button", { name: /November Fellowship/ }))
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("November Fellowship")
    expect(screen.queryByRole("button", { name: /Trisha/ })).toBeNull()

    tap(screen.getByRole("button", { name: "Change event" }))
    tap(await screen.findByRole("button", { name: /Christmas Fellowship/ }))
    await screen.findByRole("button", { name: /Trisha/ })
    late()
    await wait(100)
    expect(screen.queryByRole("button", { name: /Kyle/ })).toBeNull()
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Christmas Fellowship")
  })

  it("shows an error, not an empty list, when the list can't be loaded", async () => {
    intercept = (_method, url) => (url.includes("/checkin?") ? json({ error: "Couldn't load the list. Please try again." }, 500) : null)
    window.history.replaceState(null, "", "/admin/checkin")
    render(
      <ConsoleProvider leader={{ memberId: "leader", email: "core@example.com", role: "core" }}>
        <DoorPage />
      </ConsoleProvider>,
    )
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the list.")
    expect(screen.queryByText(/Nobody/)).toBeNull()

    intercept = () => null
    tap(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("button", { name: /Migz/ })).toBeInTheDocument()
  })

  it("keeps the list, and says so, when only a refresh fails", async () => {
    await openDoor()
    intercept = (_method, url) => (url.includes("light=1") ? json({ error: "Couldn't refresh the list." }, 500) : null)
    await wait(13_000)
    expect(await screen.findByText(/This may be out of date/)).toBeInTheDocument()
    expect(order()).toEqual(["Bea", "Migz", "Trisha"])
  })
})
