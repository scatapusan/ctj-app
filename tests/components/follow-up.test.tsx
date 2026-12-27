// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { CarePerson, FollowUpsResponse } from "@/lib/api-types"

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/follow-up", useRouter: () => ({}) }))
// Nothing has a place on the screen in here, so every tap would be a second tap on the same spot.
// Real double taps are in follow-up-taps.test.tsx.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { ConsoleProvider } from "@/components/admin/console"
import { FollowUp } from "@/components/admin/follow-up/follow-up"
import { Toaster } from "@/components/ui/toaster"

const person = (memberId: string, firstName: string, more: Partial<CarePerson> = {}): CarePerson => ({
  memberId,
  firstName,
  lastName: "Santos",
  nickname: null,
  photoUrl: null,
  group: "youth",
  core: false,
  kind: "first-timer",
  steps: 1,
  last: { eventId: "e2", name: "Worship Night", day: "2026-11-27" },
  invitedBy: null,
  latest: null,
  minor: false,
  ...more,
})

const lists = (more: Partial<FollowUpsResponse> = {}): FollowUpsResponse => ({
  enabled: true,
  firstTimers: [person("m1", "Bea"), person("m2", "Migs")],
  missing: [],
  unsure: [person("m3", "Ian", { kind: "unsure", steps: 4, last: { eventId: "e0", name: "Kickoff", day: "2026-09-25" } })],
  recentEvents: [
    { id: "e2", name: "Worship Night", day: "2026-11-27", attended: 19, headcount: null, complete: false },
    { id: "e1", name: "Barkada Night", day: "2026-10-30", attended: 20, headcount: 31, complete: false },
  ],
  completeLists: 0,
  ...more,
})

// Toasts can be swiped away, which jsdom has no idea about.
Element.prototype.setPointerCapture = () => {}

type Reply = { status?: number; json: unknown }
/** The last answer each address gives. A function decides when to answer. */
let replies: Record<string, Reply | (() => Promise<Reply>)>
let sent: { key: string; body: unknown }[]

beforeEach(() => {
  sent = []
  replies = { "GET /api/admin/me": { json: { authenticated: true } }, "GET /api/admin/follow-ups": { json: lists() } }
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit = {}) => {
      const key = `${init.method ?? "GET"} ${url.split("?")[0]}`
      sent.push({ key, body: init.body ? JSON.parse(init.body as string) : null })
      const found = replies[key]
      if (!found) throw new Error(`No answer set for ${key}`)
      const { status = 200, json } = typeof found === "function" ? await found() : found
      return { ok: status < 400, status, json: async () => json } as Response
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const open = () =>
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "core@example.com", role: "core" }}>
      <FollowUp />
      <Toaster />
    </ConsoleProvider>,
  )
const cardOf = async (name: string) => (await screen.findByText(`${name} Santos`)).closest("li")!
const posts = (path: string) => sent.filter(({ key }) => key === `POST ${path}`)

/** An answer that waits until the test lets it go. */
function held(reply: Reply) {
  let release = () => {}
  const wait = new Promise<void>((resolve) => (release = resolve))
  return { answer: () => wait.then(() => reply), release: () => act(async () => release()) }
}

describe("a tap about someone", () => {
  it("shows at once, before the server answers", async () => {
    const { answer, release } = held({ json: { ok: true } })
    replies["POST /api/admin/follow-ups"] = answer
    open()
    const card = await cardOf("Bea")
    await userEvent.click(within(card).getByRole("button", { name: "I'll say hello to Bea" }))
    expect(card).toHaveTextContent("You're on it, today")
    await release()
    expect(card).toHaveTextContent("You're on it, today")
    expect(posts("/api/admin/follow-ups")).toEqual([
      { key: "POST /api/admin/follow-ups", body: { id: expect.any(String), memberId: "m1", action: "claimed" } },
    ])
  })

  it("goes back, and says so, if it couldn't be saved", async () => {
    const { answer, release } = held({ status: 500, json: { error: "Couldn't save that. Please try again." } })
    replies["POST /api/admin/follow-ups"] = answer
    open()
    const card = await cardOf("Bea")
    await userEvent.click(within(card).getByRole("button", { name: "I'll say hello to Bea" }))
    expect(card).toHaveTextContent("You're on it")
    await release()
    await waitFor(() => expect(card).not.toHaveTextContent("You're on it"))
    expect(within(card).getByRole("button", { name: "I'll say hello to Bea" })).toBeInTheDocument()
    expect(await screen.findByText("Not saved for Bea")).toBeInTheDocument()
  })

  it("goes back to what another leader had said, not to nothing", async () => {
    const latest = { action: "claimed" as const, by: "Paolo", at: "2026-12-01T04:00:00Z" }
    replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: [person("m1", "Bea", { latest })] }) }
    replies["POST /api/admin/follow-ups"] = { status: 500, json: { error: "No." } }
    open()
    const card = await cardOf("Bea")
    expect(card).toHaveTextContent("Paolo is on it")
    await userEvent.click(within(card).getByRole("button", { name: "More about Bea" }))
    await userEvent.click(await screen.findByRole("button", { name: "They replied" }))
    expect(await screen.findByText("Not saved for Bea")).toBeInTheDocument()
    expect(card).toHaveTextContent("Paolo is on it")
  })

  it("keeps someone taken off the list in place, with a way back", async () => {
    replies["POST /api/admin/follow-ups"] = { json: { ok: true } }
    open()
    const card = await cardOf("Bea")
    await userEvent.click(within(card).getByRole("button", { name: "More about Bea" }))
    await userEvent.click(await screen.findByRole("button", { name: /Not now/ }))
    expect(card).toHaveTextContent("Off the list until they come again")
    await userEvent.click(within(card).getByRole("button", { name: /Keep Bea on the list/ }))
    expect(card).toHaveTextContent("You're on it")
    await waitFor(() =>
      expect(posts("/api/admin/follow-ups").map(({ body }) => (body as { action: string }).action)).toEqual(["not_now", "claimed"]),
    )
  })
})

describe("someone who may have been there", () => {
  async function theyWereAt(event: RegExp) {
    open()
    const card = await cardOf("Ian")
    await userEvent.click(within(card).getByRole("button", { name: "They were there: Ian" }))
    await userEvent.click(await screen.findByRole("button", { name: event }))
  }

  it("goes on the list of the event that was picked, and off this one", async () => {
    replies["POST /api/admin/checkin"] = { json: { ok: true, already: false, attendanceId: "a1", attendedAt: "2026-10-30T07:00:00Z" } }
    await theyWereAt(/Barkada Night/)
    expect(screen.queryByText("Ian Santos")).not.toBeInTheDocument()
    expect(posts("/api/admin/checkin")).toEqual([
      { key: "POST /api/admin/checkin", body: { eventId: "e1", memberId: "m3" } },
    ])
    expect(await screen.findByText("Ian added to Barkada Night")).toBeInTheDocument()

    replies["DELETE /api/admin/checkin"] = { json: { ok: true, state: "none" } }
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    expect(await screen.findByText("Ian Santos")).toBeInTheDocument()
  })

  it("comes back if it couldn't be saved", async () => {
    replies["POST /api/admin/checkin"] = { status: 500, json: { error: "Couldn't save that. Please try again." } }
    await theyWereAt(/Worship Night/)
    expect(await screen.findByText("Ian wasn't added to Worship Night")).toBeInTheDocument()
    expect(screen.getByText("Ian Santos")).toBeInTheDocument()
  })
})

it("offers to remember nothing before the database update, but still lets leaders message", async () => {
  replies["GET /api/admin/follow-ups"] = { json: lists({ enabled: false }) }
  open()
  expect(await screen.findByText(/can't remember who's been messaged yet/)).toBeInTheDocument()
  expect(screen.queryByRole("button", { name: /I'll say hello/ })).not.toBeInTheDocument()
  expect(screen.getByRole("button", { name: "Message Bea" })).toBeInTheDocument()

  await userEvent.click(within(await cardOf("Ian")).getByRole("button", { name: "More about Ian" }))
  const sheet = await screen.findByRole("dialog")
  expect(within(sheet).getByRole("button", { name: "Message" })).toBeInTheDocument()
  expect(within(sheet).queryByRole("button", { name: /Not now|They replied|I'll say hello/ })).not.toBeInTheDocument()
})

it("never calls a failed load an empty list", async () => {
  replies["GET /api/admin/follow-ups"] = { status: 500, json: { error: "Couldn't load the list. Please try again." } }
  open()
  expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the list")
  expect(screen.queryByText(/Everyone's been reached/)).not.toBeInTheDocument()

  replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: [], unsure: [], completeLists: 2 }) }
  await userEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await screen.findByText("Everyone's been reached.")).toBeInTheDocument()
})

describe("the message to a parent", () => {
  afterEach(() => void vi.useRealTimers())
  const contact = { who: "guardian", name: "Mrs. Santos", number: "0917 333 4444 / 0928 555 6666", missingGuardian: false, message: "Good day po!" }

  async function read(json: object, at = "2026-12-25T12:00:00+08:00") {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(at) })
    replies["GET /api/admin/follow-ups/contact"] = { json }
    open()
    await userEvent.click(within(await cardOf("Bea")).getByRole("button", { name: "Message Bea" }))
    const sheet = await screen.findByRole("dialog")
    await waitFor(() => expect(sheet).not.toHaveTextContent("Loading"))
    return sheet
  }

  it("shows both numbers they left, and calls the first", async () => {
    const sheet = await read(contact)
    expect(within(sheet).getByText("0917 333 4444 / 0928 555 6666")).toBeInTheDocument()
    expect(within(sheet).getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+639173334444")
    expect(sheet).not.toHaveTextContent(/It's (late|early)/)
  })

  it.each([
    ["21:00", "It's late."],
    ["07:59", "It's early."],
  ])("at %s says %s", async (clock, words) => {
    expect(await read(contact, `2026-12-25T${clock}:00+08:00`)).toHaveTextContent(words)
  })

  it("offers nothing to send when there's nobody to send it to", async () => {
    const sheet = await read({ ...contact, name: null, number: null, missingGuardian: true })
    expect(sheet).toHaveTextContent("We don't have a parent or guardian's number for Bea")
    expect(within(sheet).queryByRole("link")).toBeNull()
    expect(within(sheet).queryByRole("button", { name: "Copy" })).toBeNull()
  })
})

describe("two leaders with the same list open", () => {
  /** They put the phone away and take it out again. */
  const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))
  const byPaolo = (action: "claimed" | "moved") => ({ action, by: "Paolo", at: new Date().toISOString() })

  it("shows who the other one took, when the phone comes back", async () => {
    open()
    const card = await cardOf("Bea")
    expect(within(card).getByRole("button", { name: "I'll say hello to Bea" })).toBeInTheDocument()
    replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: [person("m1", "Bea", { latest: byPaolo("claimed") }), person("m2", "Migs")] }) }
    await comeBack()
    await waitFor(() => expect(card).toHaveTextContent("Paolo is on it, today"))
    expect(within(card).queryByRole("button", { name: "I'll say hello to Bea" })).toBeNull()
  })

  it("keeps the message someone is reading open when that person comes off the list", async () => {
    replies["GET /api/admin/follow-ups/contact"] = {
      json: { who: "guardian", name: "Mrs. Santos", number: "0918 555 0200", missingGuardian: false, message: "Good day po!" },
    }
    open()
    await userEvent.click(within(await cardOf("Bea")).getByRole("button", { name: "Message Bea" }))
    const sheet = await screen.findByRole("dialog", { name: "Message Bea's parent or guardian" })
    expect(await within(sheet).findByText("Good day po!")).toBeInTheDocument()
    replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: [person("m2", "Migs")] }) }
    await comeBack()
    await waitFor(() => expect(screen.queryByText("Bea Santos")).toBeNull())
    expect(sheet).toHaveAccessibleName("Message Bea's parent or guardian")
    expect(within(sheet).getByText("Good day po!")).toBeInTheDocument()
    expect(sent.filter(({ key }) => key === "GET /api/admin/follow-ups/contact")).toHaveLength(1)
  })

  it("leaves the cursor alone when it's the other one who took someone off Not sure", async () => {
    open()
    const button = within(await cardOf("Bea")).getByRole("button", { name: "Message Bea" })
    act(() => button.focus())
    replies["GET /api/admin/follow-ups"] = { json: lists({ unsure: [] }) }
    await comeBack()
    await waitFor(() => expect(screen.queryByText("Ian Santos")).toBeNull())
    expect(button).toHaveFocus()
  })
})

describe("someone who works by keyboard or by ear", () => {
  const said = () => screen.getAllByRole("status").map((one) => one.textContent)

  it("hears that they're on it, and goes on to the message", async () => {
    replies["POST /api/admin/follow-ups"] = { json: { ok: true } }
    open()
    const card = await cardOf("Bea")
    act(() => within(card).getByRole("button", { name: "I'll say hello to Bea" }).focus())
    await userEvent.keyboard("{Enter}")
    expect(within(card).getByRole("button", { name: "Message Bea" })).toHaveFocus()
    expect(said()).toContain("Bea: You're on it, today")
  })

  it("isn't left with that when it couldn't be saved", async () => {
    replies["POST /api/admin/follow-ups"] = { status: 500, json: { error: "Couldn't save that. Please try again." } }
    open()
    await userEvent.click(within(await cardOf("Bea")).getByRole("button", { name: "I'll say hello to Bea" }))
    expect(await screen.findByText("Not saved for Bea")).toBeInTheDocument()
    expect(said().join()).not.toContain("You're on it")
  })

  it("goes on to the message after keeping somebody on the list, too", async () => {
    replies["POST /api/admin/follow-ups"] = { json: { ok: true } }
    const latest = { action: "moved" as const, by: "Paolo", at: new Date().toISOString() }
    replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: [person("m1", "Bea", { latest })] }) }
    open()
    const card = await cardOf("Bea")
    act(() => within(card).getByRole("button", { name: /Keep Bea on the list/ }).focus())
    await userEvent.keyboard("{Enter}")
    expect(within(card).getByRole("button", { name: "Message Bea" })).toHaveFocus()
  })

  it("goes on to the first new card after Show more", async () => {
    const many = Array.from({ length: 14 }, (_, i) => person(`n${i}`, `New${i}`))
    replies["GET /api/admin/follow-ups"] = { json: lists({ firstTimers: many }) }
    open()
    await userEvent.click(await screen.findByRole("button", { name: "Show 4 more" }))
    expect(screen.getByRole("button", { name: "Message New10" })).toHaveFocus()
  })
})
