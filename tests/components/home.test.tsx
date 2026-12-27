// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { BirthdayItem, CarePerson, ConsoleEvent, HomeResponse } from "@/lib/api-types"

vi.mock("next/navigation", () => ({ usePathname: () => "/admin", useRouter: () => ({}) }))

import { ConsoleProvider } from "@/components/admin/console"
import { Home } from "@/components/admin/home/home"
import { TalkHost } from "@/components/admin/talking"
import { Toaster } from "@/components/ui/toaster"

const TODAY = "2026-12-25"

const event = (patch: Partial<ConsoleEvent>): ConsoleEvent => ({
  id: "e1",
  name: "Worship Night",
  description: null,
  day: "2026-11-27",
  startTime: "15:00:00",
  location: null,
  mode: "checkin",
  visible: true,
  phase: "past",
  attended: 19,
  registered: 0,
  headcount: null,
  doorClosedAt: null,
  doorClosedBy: null,
  complete: false,
  studyId: null,
  passage: null,
  ...patch,
})
const brief = (memberId: string, firstName: string) => ({
  memberId,
  firstName,
  lastName: "Santos",
  nickname: null,
  photoUrl: null,
  group: "ya" as const,
  core: false,
})
const person = (memberId: string, firstName: string, latest: CarePerson["latest"] = null): CarePerson => ({
  ...brief(memberId, firstName),
  minor: false,
  kind: "first-timer",
  steps: 1,
  last: { eventId: "e1", name: "Worship Night", day: "2026-11-27" },
  invitedBy: null,
  latest,
})
const homeWith = (patch: Partial<HomeResponse> = {}): HomeResponse => ({
  today: TODAY,
  focus: null,
  next: null,
  last: null,
  year: [],
  followUps: { waiting: 1, people: [person("m1", "Bibi")] },
  birthdays: { until: "2027-01-25", untilEvent: null, people: [] },
  disciples: { waiting: 0, people: [] },
  lifelinesToday: [],
  prayers: { waiting: 0, serious: false },
  checks: [],
  ...patch,
})

let answer: HomeResponse
/** How often Home has been asked for. */
let asked: number
/** Lets go of the tap that's on its way to the server. */
let release: () => void
/** What was noted about talking with someone. */
let talks: Record<string, unknown>[]

beforeEach(() => {
  asked = 0
  talks = []
  answer = homeWith()
  const saving = new Promise<void>((resolve) => (release = resolve))
  vi.stubGlobal("fetch", async (url: string, options: RequestInit = {}) => {
    const json = (body: unknown) => new Response(JSON.stringify(body))
    if (url === "/api/admin/home") {
      asked++
      return json(answer)
    }
    // The door counts who's in while Home is open.
    if (url.startsWith("/api/admin/checkin")) return json({ marks: [] })
    if (url.startsWith("/api/admin/follow-ups/contact")) {
      return json({ who: "self", name: "Bibi", number: "0917 555 0100", missingGuardian: false, message: "Hi Bibi!" })
    }
    if (options.method === "POST") {
      if (url === "/api/admin/talks") {
        const talk = JSON.parse(String(options.body)) as Record<string, unknown>
        talks.push(talk)
        return json({ ok: true, id: talk.id, day: talk.day })
      }
      await saving
      return json({ ok: true })
    }
    return json({ authenticated: true })
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const show = (more?: React.ReactNode) =>
  render(
    <ConsoleProvider leader={{ memberId: "me", email: "core@example.com", role: "core" }}>
      <Home origin="https://ctj.example" />
      {more}
    </ConsoleProvider>,
  )
/** They were in Messages, and come back to the app. */
const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")))

describe("coming back while a tap is still on its way", () => {
  it("never takes the tap back off the screen", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T04:00:00Z`) })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole("button", { name: /^Message.*Bibi Santos/ }))
    const sheet = await screen.findByRole("dialog", { name: "Message Bibi" })
    await user.click(await within(sheet).findByRole("button", { name: "Copy" }))
    await user.keyboard("{Escape}")
    const followUps = screen.getByRole("region", { name: "Follow-ups" })
    expect(followUps).toHaveTextContent("You messaged, today")

    // This answer was written before the tap got there.
    const before = asked
    await comeBack()
    await waitFor(() => expect(asked).toBe(before + 1))
    await act(async () => {})
    expect(followUps).toHaveTextContent("You messaged, today")

    // Once it's saved, what the server says is right again, and that's what is shown.
    answer = homeWith({ followUps: { waiting: 0, people: [person("m2", "Migs")] } })
    await act(async () => release())
    await waitFor(() => expect(followUps).toHaveTextContent("Migs"), { timeout: 3000 })
  })
})

it("keeps itself fresh, but how many prayers wait changes only when somebody comes back", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"], shouldAdvanceTime: true })
  answer = homeWith({ prayers: { waiting: 1, serious: false } })
  show()
  expect(await screen.findByText("1 prayer to read")).toBeInTheDocument()
  answer = homeWith({ prayers: { waiting: 2, serious: true }, followUps: { waiting: 1, people: [person("m2", "Migs")] } })
  await act(async () => void (await vi.advanceTimersByTimeAsync(5 * 60_000)))
  await waitFor(() => expect(screen.getByRole("region", { name: "Follow-ups" })).toHaveTextContent("Migs"))
  // A leader in the same room would know who has just been writing.
  expect(screen.getByText("1 prayer to read")).toBeInTheDocument()

  await comeBack()
  expect(await screen.findByText("2 prayers to read")).toBeInTheDocument()
})

describe("how the last one went", () => {
  it("goes by the room once it has been counted", async () => {
    answer = homeWith({
      last: { event: event({ headcount: 30 }), firstTimers: 5, returning: 14 },
      year: [{ eventId: "e1", name: "Worship Night", day: "2026-11-27", attended: 19, firstTimers: 5, headcount: 30 }],
    })
    show()
    expect(await screen.findByText("Worship Night: 30 came, 19 of them on the list, 5 for the first time.")).toBeInTheDocument()
  })
})

it("asks for a start time when the event has none, and only then", async () => {
  const sunday = event({ name: "Sunday Fellowship", day: "2027-01-03", phase: "upcoming", startTime: null })
  for (const noTime of [true, undefined]) {
    answer = homeWith({ focus: { event: sunday, why: "next", noTime } })
    show()
    await screen.findByRole("heading", { name: "Sunday Fellowship" })
    if (noTime) expect(screen.getByRole("link", { name: "Add it" })).toHaveAttribute("href", "/admin/events/e1")
    else expect(screen.queryByText(/no start time/)).toBeNull()
    cleanup()
  }
  // Also when last Sunday's door is still open, and it's only the next one.
  answer = homeWith({ focus: { event: event({ name: "Worship Night", phase: "past" }), why: "unclosed" }, next: { ...sunday, noTime: true } })
  show()
  expect(await screen.findByRole("link", { name: /Sunday Fellowship\s*It has no start time yet\./ })).toHaveAttribute("href", "/admin/events/e1")
})

it("names the other one that's on, or somebody ends up on the wrong list", async () => {
  answer = homeWith({ focus: { event: event({ name: "Young Adults Night", phase: "today" }), why: "today" }, alsoOn: [{ id: "youth", name: "Youth Night", when: "on right now" }, { id: "band", name: "Band Practice", when: "today" }] })
  show()
  expect(await screen.findByText("Youth Night")).toBeInTheDocument()
  expect(screen.getByText("Youth Night").parentElement).toHaveTextContent("Youth Night is on right now too.")
  // Nobody has said when that one begins.
  expect(screen.getByText("Band Practice").parentElement).toHaveTextContent("Band Practice is today too.")
  expect(screen.getAllByRole("link", { name: "Open that door" }).map((link) => link.getAttribute("href"))).toEqual(["/admin/checkin?event=youth", "/admin/checkin?event=band"])
  expect(screen.getByRole("link", { name: "Open the door" })).toHaveAttribute("href", "/admin/checkin?event=e1")
})

it("puts a missing security update before everything else, not among the things to tidy up", async () => {
  answer = homeWith({
    checks: [
      { id: "security", text: "The security update hasn't run yet." },
      { id: "pins", text: "2 members haven't chosen a PIN yet." },
    ],
  })
  show()
  const warning = await screen.findByText("The security update hasn't run yet.")
  const event = screen.getByRole("heading", { name: "Nothing planned yet" })
  expect(warning.compareDocumentPosition(event) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  expect(within(screen.getByRole("region", { name: "To tidy up" })).getAllByRole("listitem").map((one) => one.textContent)).toEqual([
    "2 members haven't chosen a PIN yet.",
  ])
})

it("goes on to the first new name after Show all birthdays", async () => {
  const people: BirthdayItem[] = Array.from({ length: 8 }, (_, i) => ({ ...brief(`b${i}`, `Kid${i}`), minor: true, day: "2027-01-04", inDays: 10, turning: null }))
  answer = homeWith({ birthdays: { until: "2027-01-25", untilEvent: "New Year Fellowship", people } })
  show()
  await userEvent.click(await screen.findByRole("button", { name: "Show all 8" }))
  expect(screen.getByRole("button", { name: /Kid4/ })).toHaveFocus()
})

describe("this leader's own disciples", () => {
  const angel = { ...brief("angel", "Angelica"), minor: false, talked: null }
  const eli = { ...brief("eli", "Elijah"), minor: true, talked: { day: "2026-12-02", how: "messaged" as const, by: "Andrea" } }
  const panel = () => screen.getByRole("region", { name: "Your disciples" })

  it("are on Home once it's been a while, with who last talked with them", async () => {
    answer = homeWith({ disciples: { waiting: 5, people: [angel, eli] } })
    show()
    await screen.findByRole("region", { name: "Your disciples" })
    expect(panel()).toHaveTextContent(/Angelica Santos.*No talk on record.*Elijah Santos.*Dec 2, Andrea messaged/)
    expect(within(panel()).getByRole("link", { name: "See all 5" })).toHaveAttribute("href", "/admin/disciples")
  })

  it("aren't there when everybody was talked with lately", async () => {
    show()
    await screen.findByRole("region", { name: "Follow-ups" })
    expect(screen.queryByRole("region", { name: "Your disciples" })).toBeNull()
  })

  it("take one tap when they've talked already, or a message, which is noted by itself", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T04:00:00Z`) })
    answer = homeWith({ disciples: { waiting: 2, people: [angel, eli] } })
    const user = userEvent.setup()
    show()
    await user.click(await screen.findByRole("button", { name: "We talked: Angelica" }))
    expect(panel()).toHaveTextContent(/Angelica Santos.*Today, with you/)
    await waitFor(() => expect(talks).toMatchObject([{ personId: "angel", day: TODAY, how: "talked" }]))

    await user.click(within(panel()).getByRole("button", { name: /^Message.*Elijah/ }))
    await user.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: "Copy" }))
    await waitFor(() => expect(talks[1]).toMatchObject({ personId: "eli", how: "messaged" }))
    await user.keyboard("{Escape}")
    expect(panel()).toHaveTextContent(/Elijah Santos.*Today, you messaged/)
  })

  it("say again what was there before, when a talk that got another day is undone", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T04:00:00Z`) })
    const faith = { ...angel, memberId: "faith", firstName: "Faith", nickname: "" }
    // jsdom has none, and a message can be swiped away.
    Element.prototype.setPointerCapture = () => undefined
    answer = homeWith({ disciples: { waiting: 1, people: [faith] } })
    const user = userEvent.setup()
    show(
      <>
        <TalkHost />
        <Toaster />
      </>,
    )
    await screen.findByRole("button", { name: "We talked: Faith" })
    const before = panel()!.textContent
    await user.click(screen.getByRole("button", { name: "We talked: Faith" }))
    expect(panel()).toHaveTextContent(/Today, with you/)
    await user.click(await screen.findByRole("button", { name: "Not today" }))
    await user.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: "Yesterday" }))
    await waitFor(() => expect(panel()).toHaveTextContent(/Yesterday, with you/))
    await user.click(await screen.findByRole("button", { name: "Undo" }))
    await waitFor(() => expect(panel()!.textContent).toBe(before))
  })

  it("keep the later of two talks when the earlier one is undone", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T04:00:00Z`) })
    const grace = { ...angel, memberId: "grace", firstName: "Grace", nickname: "" }
    Element.prototype.setPointerCapture = () => undefined
    answer = homeWith({ disciples: { waiting: 1, people: [grace] } })
    const user = userEvent.setup()
    show(
      <>
        <TalkHost />
        <Toaster />
      </>,
    )
    await user.click(await screen.findByRole("button", { name: "We talked: Grace" }))
    await user.click(await screen.findByRole("button", { name: "Not today" }))
    await user.click(await within(await screen.findByRole("dialog")).findByRole("button", { name: "Yesterday" }))
    await waitFor(() => expect(panel()).toHaveTextContent(/Yesterday, with you/))
    await user.click(screen.getByRole("button", { name: "We talked: Grace" }))
    await waitFor(() => expect(panel()).toHaveTextContent(/Today, with you/))
    const yesterday = screen.getAllByRole("button", { name: "Undo" }).find((button) => /yesterday/.test(button.closest("li")!.textContent!))!
    await user.click(yesterday)
    await waitFor(() => expect(yesterday).not.toBeInTheDocument())
    expect(panel()).toHaveTextContent(/Today, with you/)
  })
})
