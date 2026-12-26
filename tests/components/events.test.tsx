// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ConsoleProvider } from "@/components/admin/console"
import { EventPage } from "@/components/admin/events/event-page"
import { EventsList } from "@/components/admin/events/events-list"
import { lastFellowship, nameForDay, suggestDay } from "@/components/admin/events/planning"
import { layoutPoster, PAGE } from "@/components/admin/events/poster-layout"
import type { ConsoleEvent } from "@/lib/api-types"
import { eventPath } from "@/lib/event-path"

const router = { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }
let query = ""
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  usePathname: () => "/admin/events",
  useSearchParams: () => new URLSearchParams(query),
}))

const TODAY = "2026-12-25"
const ID = "11111111-1111-4111-8111-111111111111"

const event = (patch: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  id: ID,
  name: "November Fellowship 2026",
  description: null,
  day: "2026-11-29",
  startTime: "15:00:00",
  location: "CTJCC Marikina",
  mode: "checkin",
  visible: true,
  phase: "past",
  attended: 0,
  registered: 0,
  headcount: null,
  doorClosedAt: null,
  doorClosedBy: null,
  complete: false,
  studyId: null,
  passage: null,
  ...patch,
})

type Reply = { status?: number; json: unknown }
let replies: Record<string, Reply>
let sent: { method: string; url: string; body: Record<string, unknown> | null }[]

function serve(events: ConsoleEvent[], more: Record<string, Reply> = {}) {
  replies = {
    "GET /api/admin/me": { json: { authenticated: true } },
    "GET /api/admin/events": { json: { today: TODAY, events, hasDetails: true } },
    [`GET /api/admin/events/${ID}/recap`]: { status: 500, json: { error: "Not part of this test." } },
    ...more,
  }
}

// jsdom has none, and the switch in the form measures itself with one.
class NoResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", NoResizeObserver)
  query = ""
  sent = []
  vi.clearAllMocks()
  vi.stubGlobal("fetch", async (url: string, options: RequestInit = {}) => {
    const method = options.method ?? "GET"
    sent.push({ method, url, body: options.body ? JSON.parse(String(options.body)) : null })
    const reply = replies[`${method} ${url}`]
    if (!reply) throw new Error(`No reply set for ${method} ${url}`)
    return new Response(JSON.stringify(reply.json), { status: reply.status ?? 200 })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = (screenToShow: React.ReactNode, role: "admin" | "core" = "admin") =>
  render(<ConsoleProvider leader={{ memberId: "m1", email: "leader@example.com", role }}>{screenToShow}</ConsoleProvider>)

const writes = () => sent.filter((request) => request.method !== "GET")

describe("the list", () => {
  it("never adds who came to who only signed up", async () => {
    serve([event({ name: "Retreat", mode: "retreat", attended: 39, registered: 5 })])
    show(<EventsList />)
    expect(await screen.findByText("39 came")).toBeInTheDocument()
    expect(screen.getByText("5 signed up, not marked")).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent("44")
  })

  it("says so when it couldn't load, instead of looking empty", async () => {
    serve([], { "GET /api/admin/events": { status: 500, json: { error: "Couldn't load events. Please try again." } } })
    show(<EventsList />)
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load events")
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
    expect(screen.queryByText("Nothing planned yet")).toBeNull()
  })

  it("puts what's next first and offers its door", async () => {
    serve([
      event({ id: "b", name: "Later", day: "2027-02-28", phase: "upcoming" }),
      event({ id: "a", name: "Sooner", day: "2027-01-31", phase: "upcoming" }),
    ])
    show(<EventsList />)
    const names = (await screen.findAllByRole("heading", { level: 3 })).map((heading) => heading.textContent)
    expect(names).toEqual(["Sooner", "Later"])
    expect(screen.getAllByRole("link", { name: "Open the door" })).toHaveLength(1)
    expect(screen.getByRole("link", { name: "Open the door" })).toHaveAttribute("href", "/admin/checkin?event=a")
  })
})

describe("what a core leader is offered", () => {
  it("has no Retreat when making an event", async () => {
    query = "new=1"
    serve([])
    show(<EventsList />, "core")
    const form = await screen.findByRole("dialog", { name: "New event" })
    expect(within(form).queryByText("Retreat")).toBeNull()
    expect(within(form).queryByText("Kind of event")).toBeNull()
  })

  it("has Retreat for an admin", async () => {
    query = "new=1"
    serve([])
    show(<EventsList />, "admin")
    expect(await screen.findByRole("radio", { name: /Retreat/ })).toBeInTheDocument()
  })

  it("has no Delete on an event", async () => {
    serve([event({ phase: "today", day: TODAY })])
    show(<EventPage id={ID} origin="https://ctj.example" />, "core")
    expect(await screen.findByRole("button", { name: "Hide this event" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull()
  })

  it("explains why an old event can't be changed", async () => {
    serve([event()])
    show(<EventPage id={ID} origin="https://ctj.example" />, "core")
    expect(await screen.findByText(/Only an admin can change an event from more than two weeks ago/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Edit event" })).toBeNull()
  })
})

describe("same as last time", () => {
  it("suggests the last Sunday of this month while it's still ahead, or today", () => {
    expect(suggestDay("2026-11-03", [])).toBe("2026-11-29")
    expect(suggestDay("2026-11-29", [])).toBe("2026-11-29")
  })
  it("moves to next month once it has passed", () => {
    expect(suggestDay("2026-11-30", [])).toBe("2026-12-27")
    expect(suggestDay("2026-08-31", [])).toBe("2026-09-27")
  })
  it("crosses into the new year", () => {
    expect(suggestDay("2026-12-28", [])).toBe("2027-01-31")
  })
  it("skips a Sunday that already has an event", () => {
    expect(suggestDay("2026-12-25", [{ day: "2026-12-27" }])).toBe("2027-01-31")
  })

  it("copies the last fellowship that was held, not a retreat or a cancelled one", () => {
    const events = [
      event({ id: "next", phase: "upcoming" }),
      event({ id: "cancelled", visible: false }),
      event({ id: "retreat", mode: "retreat", attended: 30 }),
      event({ id: "held", visible: false, attended: 20 }),
    ]
    expect(lastFellowship(events)?.id).toBe("held")
  })

  it("updates a month and a year in the name, and leaves other words alone", () => {
    expect(nameForDay("November Fellowship 2026", "2027-01-31")).toBe("January Fellowship 2027")
    expect(nameForDay("Pagtitipon ng Nobyembre", "2027-01-31")).toBe("Pagtitipon ng Enero")
    expect(nameForDay("NOV Night", "2027-01-31")).toBe("JAN Night")
    expect(nameForDay("Sino ang may kaibigan?", "2027-01-31")).toBe("Sino ang may kaibigan?")
    expect(nameForDay("Marching Orders", "2027-01-31")).toBe("Marching Orders")
  })

  it("fills the form and sends exactly that", async () => {
    query = "new=1"
    serve([event()], { "POST /api/admin/events": { json: { ok: true, event: event({ id: "made" }) } } })
    show(<EventsList />)
    expect(await screen.findByRole("radio", { name: /Same as last time/ })).toBeChecked()
    expect(screen.getByLabelText("Name")).toHaveValue("December Fellowship 2026")
    expect(screen.getByLabelText("Date")).toHaveValue("2026-12-27")
    expect(screen.getByText("Sunday, Dec 27, 2026")).toBeInTheDocument()

    await userEvent.click(screen.getByRole("button", { name: "Create event" }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/events/made"))
    expect(writes()).toHaveLength(1)
    expect(writes()[0].body).toMatchObject({
      name: "December Fellowship 2026",
      event_date: "2026-12-27",
      start_time: "15:00",
      location: "CTJCC Marikina",
      registration_mode: "checkin",
      is_active: true,
    })
  })

  it("keeps what was typed when saving fails", async () => {
    query = "new=1"
    serve([], { "POST /api/admin/events": { status: 500, json: { error: "Couldn't create the event. Please try again." } } })
    show(<EventsList />)
    await userEvent.type(await screen.findByLabelText("Name"), "Gala")
    await userEvent.click(screen.getByRole("button", { name: "Create event" }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't create the event")
    expect(screen.getByLabelText("Name")).toHaveValue("Gala")
    expect(router.replace).not.toHaveBeenCalled()
  })
})

describe("a form that Back took away", () => {
  const name = () => screen.findByLabelText("Name")
  /** An iPhone's swipe closes it without asking. */
  const swipeBack = () => cleanup()

  beforeEach(() => {
    query = "new=1"
    window.sessionStorage.clear()
  })

  it("still has what was typed, until they start over", async () => {
    serve([event()])
    show(<EventsList />)
    await userEvent.clear(await name())
    await userEvent.type(await name(), "Game night")
    swipeBack()

    show(<EventsList />)
    expect(await name()).toHaveValue("Game night")
    await userEvent.click(screen.getByRole("button", { name: "Start over" }))
    expect(await name()).toHaveValue("December Fellowship 2026")
    swipeBack()

    show(<EventsList />)
    expect(await name()).toHaveValue("December Fellowship 2026")
    expect(screen.queryByRole("button", { name: "Start over" })).not.toBeInTheDocument()
  })

  it("starts fresh when they left it on purpose", async () => {
    serve([])
    show(<EventsList />)
    await userEvent.type(await name(), "Game night")
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    await userEvent.click(await screen.findByRole("button", { name: "Leave" }))
    cleanup()
    show(<EventsList />)
    expect(await name()).toHaveValue("")
  })

  it("makes one event when the reply got lost before the swipe", async () => {
    serve([], { "POST /api/admin/events": { status: 500, json: { error: "Couldn't create the event. Please try again." } } })
    show(<EventsList />)
    await userEvent.type(await name(), "Game night")
    await userEvent.click(screen.getByRole("button", { name: "Create event" }))
    await screen.findByRole("alert")
    const id = writes()[0].body!.id as string
    swipeBack()

    show(<EventsList />)
    await userEvent.click(await screen.findByRole("button", { name: "Create event" }))
    await waitFor(() => expect(writes()).toHaveLength(2))
    expect(writes()[1].body!.id).toBe(id)
    swipeBack()

    // It had been saved after all: there's nothing left to carry on with.
    serve([event({ id, name: "Game night" })])
    show(<EventsList />)
    await name()
    expect(screen.queryByRole("button", { name: "Start over" })).not.toBeInTheDocument()
  })
})

describe("the poster", () => {
  it("points a retreat at its sign-up form and a fellowship at check-in", () => {
    expect(eventPath(event())).toBe(`/attend?event=${ID}`)
    expect(eventPath(event({ mode: "retreat" }))).toBe(`/retreat?event=${ID}`)
  })

  it("keeps everything on the page, and the code its full size, whatever the event is called", () => {
    const measure = (text: string, size: number) => text.length * size * 0.56
    const names = ["Gala", "Youth & YA Fellowship", "Napakahabang".repeat(10), "Isang mahabang pangalan ng retreat ".repeat(3)]
    for (const title of names) {
      const { texts, qr, plate, print } = layoutPoster(
        {
          seed: ID,
          url: `https://ctj-marikina.example/attend?event=${ID}`,
          title,
          details: "3:00 PM, Bernadette Marie Villanueva-Concepcion Memorial Hall, Barangay San Roque, Marikina City",
          instruction: "Scan to check in",
          day: "2027-04-14",
        },
        measure,
      )
      expect(qr.cell * 37).toBeGreaterThanOrEqual(110)
      expect(plate.y).toBeGreaterThan(0)
      expect(print.height).toBeGreaterThan(20)
      for (const { text, x, y, size } of texts) {
        expect(x + measure(text, size)).toBeLessThanOrEqual(PAGE.width)
        expect(y).toBeLessThan(PAGE.height)
      }
    }
  })
})

describe("the name on the poster", () => {
  it("gets smaller before a word is ever cut in two", () => {
    const measure = (text: string, size: number) => text.length * size * 0.62
    const { texts } = layoutPoster(
      { seed: ID, url: "https://ctj.example/attend", title: "Pagpapasalamat at Night Fellowship", details: "", instruction: "I-scan", day: null },
      measure,
    )
    const words = texts.flatMap((line) => line.text.split(" "))
    expect(words).toEqual(expect.arrayContaining(["Pagpapasalamat", "at", "Night", "Fellowship"]))
  })
})

describe("deleting", () => {
  it("does nothing until it's confirmed, and says what goes", async () => {
    serve([event({ attended: 39, registered: 5, mode: "retreat" })], { [`DELETE /api/admin/events/${ID}`]: { json: { ok: true } } })
    show(<EventPage id={ID} origin="https://ctj.example" />)
    await userEvent.click(await screen.findByRole("button", { name: "Delete this event" }))

    const question = screen.getByRole("alertdialog")
    expect(question).toHaveTextContent("39 people came")
    expect(question).toHaveTextContent("5 sign-ups")
    expect(question).toHaveTextContent("baby photos")
    expect(question).toHaveTextContent("can't be undone")
    await userEvent.click(within(question).getByRole("button", { name: "Keep it" }))
    expect(writes()).toHaveLength(0)

    await userEvent.click(screen.getByRole("button", { name: "Delete this event" }))
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete event" }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/events"))
    expect(writes()).toEqual([{ method: "DELETE", url: `/api/admin/events/${ID}`, body: null }])
  })
})

describe("recording a seminar", () => {
  const person = (memberId: string, firstName: string, state: string) => ({
    memberId,
    attendanceId: `a-${memberId}`,
    firstName,
    lastName: "Cruz",
    nickname: null,
    photoUrl: null,
    group: "youth",
    core: false,
    guest: false,
    state,
    attendedAt: null,
    lastSeen: null,
    recent: true,
    birthday: false,
    retreat: null,
  })

  it("sends only the people who were there and are still checked", async () => {
    const past = event({ attended: 3, registered: 1 })
    serve([past], {
      [`GET /api/admin/checkin?eventId=${ID}`]: {
        json: {
          event: past,
          canSaveHeadcount: true,
          people: [
            person("ana", "Ana", "attended"),
            person("ben", "Ben", "attended"),
            person("cara", "Cara", "attended"),
            person("dan", "Dan", "registered"),
            person("eli", "Eli", "none"),
          ],
        },
      },
      [`POST /api/admin/events/${ID}/seminar`]: { json: { ok: true, recorded: 1, already: 1 } },
    })
    show(<EventPage id={ID} origin="https://ctj.example" />)
    await userEvent.click(await screen.findByRole("button", { name: "Record a seminar" }))
    await userEvent.click(await screen.findByRole("checkbox", { name: /Ben/ }))
    expect(screen.queryByRole("checkbox", { name: /Dan|Eli/ })).toBeNull()
    await userEvent.click(screen.getByRole("radio", { name: "Fresh Start" }))
    await userEvent.click(screen.getByRole("button", { name: "Record for 2 people" }))

    const question = screen.getByRole("alertdialog", { name: "Record Fresh Start for 2 people?" })
    expect(writes()).toHaveLength(0)
    await userEvent.click(within(question).getByRole("button", { name: "Record Fresh Start" }))
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(writes()[0].body).toEqual({ seminar: "completed_fresh_start", memberIds: ["ana", "cara"] })
  })
})
