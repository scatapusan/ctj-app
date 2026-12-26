// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { ConsoleProvider } from "@/components/admin/console"
import { EventPage } from "@/components/admin/events/event-page"
import { EventsList } from "@/components/admin/events/events-list"
import { howManyCame } from "@/components/admin/events/planning"
import type { ConsoleEvent, Recap } from "@/lib/api-types"
import { router } from "../helpers/navigation"

/**
 * Two leaders look after the same event, on two phones, on weak signal. What
 * one of them changes must survive the other one saving something else.
 */

const TODAY = "2026-12-25"
const ID = "11111111-1111-4111-8111-111111111111"

const event = (patch: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  id: ID,
  name: "New Year Fellowship",
  description: null,
  day: "2027-01-25",
  startTime: "15:00:00",
  location: "CTJCC Marikina",
  mode: "checkin",
  visible: true,
  phase: "upcoming",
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
const past = (patch: Partial<ConsoleEvent> = {}) => event({ name: "Worship Night", day: "2026-11-27", phase: "past", attended: 19, ...patch })

const recapOf = (of: ConsoleEvent): Recap => ({
  event: of,
  youth: 12,
  ya: 7,
  kids: 0,
  noBirthday: 0,
  firstTimers: [],
  cameBack: [],
  birthdays: [],
  noGuardian: 0,
  next: null,
})

/** What the server has. Tests change it the way another leader would. */
let stored: ConsoleEvent[]
/** What to do with the next change that's sent. "lost": saved, but the reply never comes. */
let next: "ok" | "lost"
let sent: { method: string; url: string; body: Record<string, unknown> }[]

beforeEach(() => {
  // jsdom has none, and the switch in the form measures itself with one.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  window.history.replaceState(null, "", "/admin/events")
  vi.clearAllMocks()
  sent = []
  next = "ok"
  const json = (body: unknown) => new Response(JSON.stringify(body))
  vi.stubGlobal("fetch", async (url: string, options: RequestInit = {}) => {
    const method = options.method ?? "GET"
    if (url === "/api/admin/me") return json({ authenticated: true })
    if (method === "GET" && url === "/api/admin/events") return json({ today: TODAY, events: stored, hasDetails: true })
    if (url.endsWith("/recap")) return json(recapOf(stored[0]))
    const body = options.body ? JSON.parse(String(options.body)) : {}
    sent.push({ method, url, body })
    if (method === "POST" && !stored.some((one) => one.id === body.id)) stored = [event({ id: body.id, name: body.name, day: body.event_date }), ...stored]
    if (next === "lost") {
      next = "ok"
      throw new TypeError("Failed to fetch")
    }
    return json({ ok: true, event: stored[0] })
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const show = (what: React.ReactNode, role: "admin" | "core" = "admin") =>
  render(<ConsoleProvider leader={{ memberId: "m1", email: "leader@example.com", role }}>{what}</ConsoleProvider>)
const page = <EventPage id={ID} origin="https://ctj.example" />

/** They put the phone away and take it out again. */
const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))
const editForm = async () => {
  await userEvent.click(await screen.findByRole("button", { name: "Edit event" }))
  return screen.findByRole("dialog", { name: "Edit event" })
}

describe("editing an event another leader is editing too", () => {
  it("sends only what this leader changed", async () => {
    stored = [event()]
    show(page)
    const form = await editForm()
    await userEvent.type(within(form).getByLabelText(/Note for leaders/), "Paolo brings the speakers")
    await userEvent.click(within(form).getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(sent).toEqual([{ method: "PATCH", url: `/api/admin/events/${ID}`, body: { description: "Paolo brings the speakers" } }])
  })

  it("just closes when nothing was changed", async () => {
    stored = [event()]
    show(page)
    await userEvent.click(within(await editForm()).getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(sent).toEqual([])
  })

  it("shows what the other one changed when the phone comes back", async () => {
    stored = [event()]
    show(page)
    expect(await screen.findByText(/Monday, January 25, 2027/)).toBeInTheDocument()
    stored = [event({ day: "2027-01-31", startTime: "17:00:00", visible: false })]
    await comeBack()
    expect(await screen.findByText(/Sunday, January 31, 2027/)).toBeInTheDocument()
    expect(screen.getByText("Only leaders can see this event")).toBeInTheDocument()
  })

  it("leaves an open form alone when that happens, and doesn't send the old date back", async () => {
    stored = [event({ registered: 4 })]
    show(page)
    const form = await editForm()
    await userEvent.type(within(form).getByLabelText(/Note for leaders/), "Bring a gift")
    stored = [event({ registered: 4, day: "2027-01-31", visible: false })]
    await comeBack()
    await screen.findByText(/Sunday, January 31, 2027/)
    expect(within(form).getByLabelText(/Note for leaders/)).toHaveValue("Bring a gift")
    // It isn't this leader who moved it, so nothing is said here about moving it.
    expect(within(form).queryByText(/on its list already/)).toBeNull()
    await userEvent.click(within(form).getByRole("button", { name: "Save changes" }))
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0].body).toEqual({ description: "Bring a gift" })
  })

  it("says the thank-you message again after a past date is corrected", async () => {
    stored = [past()]
    show(page)
    expect(await screen.findAllByText(/came on Nov 27!/)).not.toHaveLength(0)
    const form = await editForm()
    const day = within(form).getByLabelText("Date")
    await userEvent.clear(day)
    await userEvent.type(day, "2026-11-26")
    stored = [past({ day: "2026-11-26" })]
    await userEvent.click(within(form).getByRole("button", { name: "Save changes" }))
    expect(await screen.findAllByText(/came on Nov 26!/)).not.toHaveLength(0)
    expect(screen.queryByText(/Nov 27/)).toBeNull()
  })
})

describe("making an event on weak signal", () => {
  async function fillIn(name: string) {
    window.history.replaceState(null, "", "/admin/events?new=1")
    show(<EventsList />, "core")
    await userEvent.type(await screen.findByLabelText("Name"), name)
  }
  const create = () => userEvent.click(screen.getByRole("button", { name: "Create event" }))

  it("is one event, however often they have to tap", async () => {
    stored = []
    next = "lost"
    await fillIn("January Fellowship")
    await create()
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal")
    // The list behind has it by now. It's this form's own event, not another one on that day.
    await comeBack()
    expect(screen.queryByText(/already on that day/)).toBeNull()
    await create()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(`/admin/events/${stored[0].id}`))
    const ids = sent.map(({ body }) => body.id)
    expect(ids).toHaveLength(2)
    expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/)
    expect(ids[1]).toBe(ids[0])
    expect(stored).toHaveLength(1)
  })
})

/** Chrome's own way of telling a page that Android's Back was pressed. The last one made hears it first. */
const watchers: EventTarget[] = []
class FakeWatcher extends EventTarget {
  constructor() {
    super()
    watchers.push(this)
  }
  destroy() {
    const at = watchers.indexOf(this)
    if (at >= 0) watchers.splice(at, 1)
  }
}
function pressBack() {
  const top = watchers.pop()
  if (!top) return "left the page"
  act(() => void top.dispatchEvent(new Event("close")))
  return "stayed"
}

describe("leaving a half-filled form", () => {
  it("asks each time, answers to the keyboard, and keeps what was typed", async () => {
    watchers.length = 0
    vi.stubGlobal("CloseWatcher", FakeWatcher)
    stored = [event()]
    show(page)
    const form = await editForm()
    const note = within(form).getByLabelText(/Note for leaders/)
    await userEvent.type(note, "Half a thought")
    for (let press = 1; press <= 2; press++) {
      expect(pressBack(), `press ${press}`).toBe("stayed")
      const question = await screen.findByRole("alertdialog", { name: "Leave without saving?" })
      await waitFor(() => expect(within(question).getByRole("button", { name: "Keep editing" })).toHaveFocus())
      await userEvent.keyboard("{Enter}")
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
      expect(note).toHaveValue("Half a thought")
      expect(note).toHaveFocus()
    }
    pressBack()
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(sent).toEqual([])
    expect(pressBack()).toBe("left the page")
  })
})

describe("a form that was opened and closed again", () => {
  it("leaves nothing behind for Back to go through", async () => {
    stored = [event()]
    show(page)
    const before = window.history.length
    for (let time = 1; time <= 3; time++) {
      const form = await editForm()
      await userEvent.click(within(form).getByRole("button", { name: "Close" }))
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    }
    // One step forward again, and none of them in the way.
    expect(window.history.length).toBeLessThanOrEqual(before + 1)
  })
})

describe("hiding an event and showing it again", () => {
  it("moves the cursor to what took the button's place", async () => {
    stored = [event()]
    show(page)
    stored = [event({ visible: false })]
    await userEvent.click(await screen.findByRole("button", { name: "Hide this event" }))
    await waitFor(() => expect(screen.getByRole("region", { name: "Only leaders can see this event" })).toHaveFocus())
    stored = [event()]
    await userEvent.click(screen.getByRole("button", { name: "Show it to everyone" }))
    expect(await screen.findByRole("region", { name: "Tell people" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Edit event" })).toHaveFocus()
    expect(sent.map(({ body }) => body)).toEqual([{ is_active: false }, { is_active: true }])
  })

  it("doesn't take the cursor when it's another leader who hid it", async () => {
    stored = [event()]
    show(page)
    const edit = await screen.findByRole("button", { name: "Edit event" })
    act(() => edit.focus())
    stored = [event({ visible: false })]
    await comeBack()
    expect(await screen.findByText("Only leaders can see this event")).toBeInTheDocument()
    expect(edit).toHaveFocus()
  })

  it("also says so for last night's, which people can still open today", async () => {
    stored = [past({ day: "2026-12-24", visible: false })]
    show(page, "core")
    expect(await screen.findByRole("button", { name: "Show it to everyone" })).toBeInTheDocument()
  })
})

describe("what the page says happened", () => {
  it("lets a leader leave old retreat sign-ups alone", async () => {
    stored = [past({ mode: "retreat", registered: 1 })]
    show(page)
    expect(await screen.findByText(/1 person signed up and was never marked. Did they come/)).toBeInTheDocument()
    expect(screen.getByText("If they didn't, there's nothing to do.")).toBeInTheDocument()
  })

  it("goes by the room once it has been counted", async () => {
    stored = [past({ headcount: 30 })]
    show(<EventsList />)
    expect(await screen.findByText("30 came, 19 of them on the list")).toBeInTheDocument()
  })

  it.each([
    [{ phase: "past", attended: 19, headcount: null }, "19 came"],
    [{ phase: "past", attended: 0, headcount: 30 }, "30 came, none of them on the list"],
    // Counted after some had gone home. Everyone on the list still came.
    [{ phase: "past", attended: 19, headcount: 6 }, "19 came"],
    [{ phase: "today", attended: 6, headcount: null }, "6 here"],
  ] as const)("%o is %s", (event, words) => {
    expect(howManyCame(event)).toBe(words)
  })
})
