// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CheckIn, type CheckInProps } from "@/components/public/check-in/check-in"
import { api, ApiFailure } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"

/**
 * What happens at the church door, on one phone that several people may use.
 * These are about what goes wrong there: someone checked in who never tapped,
 * one tap sent twice, answers lost to a bad signal, a child signed up without
 * their parent knowing, and one person's details left on screen for the next.
 */

vi.mock("@/lib/api-client", async (original) => ({
  ...(await original<typeof import("@/lib/api-client")>()),
  api: vi.fn(),
}))
const router = vi.hoisted(() => ({ refresh: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => router }))
// The taps here come faster than any thumb, all in one place. What stops those has its own tests: double-taps.test.tsx.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))
vi.mock("@/components/public/check-in/time-to-read", () => ({ TimeToRead: ({ children }: { children: React.ReactNode }) => children }))

const call = vi.mocked(api)
const today = manilaDay()

const event: CheckInProps["event"] = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Christmas Fellowship",
  day: today,
  startTime: "15:00:00",
  location: null,
  mode: "checkin",
  window: "open",
  study: null,
}

const bea: KnownPerson = { id: "bea", firstName: "Bea", lastInitial: "S.", state: "none", attendedAt: null, arrival: null }

const passFor = (person: Pick<KnownPerson, "id" | "firstName" | "lastInitial">, more: Partial<PassInfo> = {}): PassInfo => ({
  memberId: person.id,
  firstName: person.firstName,
  lastInitial: person.lastInitial,
  attendedAt: `${today}T07:12:00.000Z`,
  already: false,
  arrival: 12,
  group: "youth",
  firstTime: false,
  ...more,
})

const asOpened = (props: Partial<CheckInProps>): CheckInProps => ({ event, today, remembered: [], passes: [], next: null, leaderPhone: false, isNew: false, askInviter: true, ...props })
const open = (props: Partial<CheckInProps> = {}) => render(<CheckIn {...asOpened(props)} />)

const button = (name: string | RegExp) => screen.getByRole("button", { name })

describe("a slip at home, before the doors open", () => {
  const early = { ...event, doorsOpen: Date.now() + 60 * 60_000 }

  it("goes away with the pass that said PRESENT, for that one person only", async () => {
    const goTo = vi.fn()
    vi.stubGlobal("location", { ...window.location, replace: goTo })
    const kyla: KnownPerson = { ...bea, id: "kyla", firstName: "Kyla", state: "attended" }
    open({ event: early, remembered: [{ ...bea, state: "attended" }, kyla], passes: [passFor(bea, { mine: true }), passFor(kyla)] })
    // Kyla was tapped in by a leader. That takes a leader to undo.
    expect(screen.queryByRole("button", { name: /Kyla isn't there/ })).toBeNull()
    call.mockResolvedValue({ ok: true })
    await userEvent.click(button("Bea isn't there yet"))
    expect(call).toHaveBeenCalledWith("/api/attend/check-in", { method: "DELETE", body: { eventId: event.id, memberIds: ["bea"] } })
    // A page that's all new: a part of the old one could go on saying PRESENT.
    await waitFor(() => expect(goTo).toHaveBeenCalledWith(`/attend?event=${event.id}`))
    vi.unstubAllGlobals()
  })
})
const sent = (url: string) => call.mock.calls.filter(([to]) => to === url)
const bodyOf = (url: string, nth = 0) => sent(url)[nth][1]!.body as Record<string, unknown>

/** A birthday that makes someone this old today. */
const born = (age: number) => {
  const day = addDays(today, -40)
  return { year: String(Number(day.slice(0, 4)) - age), month: String(Number(day.slice(5, 7))), day: String(Number(day.slice(8, 10))) }
}

async function fillCard({ age }: { age: number }) {
  const birthday = born(age)
  await userEvent.type(screen.getByLabelText("First name"), "Mika")
  await userEvent.type(screen.getByLabelText("Last name"), "Reyes")
  await userEvent.type(screen.getByLabelText("Day"), birthday.day)
  await userEvent.selectOptions(screen.getByLabelText("Month"), birthday.month)
  await userEvent.type(screen.getByLabelText("Year"), birthday.year)
}

async function findAndCheckIn(person: KnownPerson, email: string) {
  call.mockResolvedValueOnce({ people: [{ ...person, core: false }], registration: null })
  await userEvent.type(screen.getByLabelText("Email or cellphone number"), email)
  await userEvent.click(button("Find me"))
  call.mockResolvedValueOnce({ passes: [passFor(person)] })
  await userEvent.click(await screen.findByRole("button", { name: "Yes, I'm here" }))
  await screen.findByRole("button", { name: "Check in someone else" })
}

beforeEach(() => {
  call.mockReset()
  window.sessionStorage.clear()
  window.history.replaceState(null, "")
  window.scrollTo = vi.fn()
  Element.prototype.scrollIntoView = vi.fn()
  // jsdom has no layout, and the tick boxes measure themselves.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(cleanup)

describe("a brother who types the family's number after his sister is in", () => {
  it("can say that it isn't him, and goes on to his own card", async () => {
    open()
    const denise: KnownPerson = { ...bea, id: "denise", firstName: "Denise", state: "attended", attendedAt: `${today}T07:12:00.000Z`, arrival: 3 }
    call.mockResolvedValueOnce({ people: [{ ...denise, core: false }], registration: null })
    await userEvent.type(screen.getByLabelText("Email or cellphone number"), "0917 555 0470")
    await userEvent.click(button("Find me"))
    expect(await screen.findByRole("heading", { name: "You're in, Denise!" })).toBeInTheDocument()
    await userEvent.click(button("That's not me"))
    expect(await screen.findByRole("heading", { name: "Welcome! Tell us about yourself." })).toBeInTheDocument()
    expect(screen.getByLabelText(/^Your cellphone number/)).toHaveValue("0917 555 0470")
  })

  it("isn't asked of someone who has just checked in", async () => {
    open()
    await findAndCheckIn(bea, "bea@example.com")
    expect(screen.queryByRole("button", { name: "That's not me" })).toBeNull()
  })
})

describe("someone this phone remembers", () => {
  it("is greeted, and not checked in until they tap", async () => {
    open({ remembered: [bea] })
    expect(screen.getByRole("heading", { level: 1, name: "Hi, Bea!" })).toBeInTheDocument()
    expect(call).not.toHaveBeenCalled()

    call.mockResolvedValueOnce({ passes: [passFor(bea)] })
    await userEvent.click(button("Yes, I'm here"))
    expect(await screen.findByRole("heading", { level: 1, name: "You're in, Bea!" })).toHaveFocus()
    expect(bodyOf("/api/attend/check-in")).toEqual({ eventId: event.id, memberIds: ["bea"] })
  })

  it("can also say that they can't make it after all, when they had said they're coming", async () => {
    const comes: KnownPerson = { ...bea, state: "registered" }
    open({ remembered: [comes] })
    call.mockResolvedValue({ ok: true })
    await userEvent.click(button("I can't make it after all"))
    expect(bodyOf("/api/attend/going")).toEqual({ eventId: event.id, memberIds: ["bea"], going: false })
    expect(screen.queryByRole("button", { name: /can't make it/ })).toBeNull()
    // If plans change again, they can still walk in.
    expect(button("Yes, I'm here")).toBeInTheDocument()
    cleanup()
    open({ remembered: [comes, { ...bea, id: "kyla", firstName: "Kyla" }] })
    expect(button("Bea can't make it after all")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Kyla can't/ })).toBeNull()
  })

  it("sends one request for a double tap", async () => {
    let reply: (value: unknown) => void = () => {}
    call.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
    open({ remembered: [bea] })
    await userEvent.dblClick(button("Yes, I'm here"))
    expect(button("One moment")).toHaveAttribute("aria-busy", "true")
    expect(sent("/api/attend/check-in")).toHaveLength(1)
    await act(async () => reply({ passes: [passFor(bea)] }))
    expect(screen.getByLabelText("Present")).toBeInTheDocument()
  })

  it("stays on the step and says why when it didn't go through", async () => {
    call.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    open({ remembered: [bea] })
    await userEvent.click(button("Yes, I'm here"))
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal")
    expect(screen.getByRole("heading", { level: 1, name: "Hi, Bea!" })).toBeInTheDocument()

    call.mockResolvedValueOnce({ passes: [passFor(bea)] })
    await userEvent.click(button("Yes, I'm here"))
    expect(await screen.findByLabelText("Present")).toBeInTheDocument()
    // The first one may have got through. Then the mark is theirs, and they can still take it back.
    expect(bodyOf("/api/attend/check-in", 0)).not.toHaveProperty("triedMs")
    expect(bodyOf("/api/attend/check-in", 1)).toHaveProperty("triedMs", [expect.any(Number)])
  })

  it("still has the pass when they come Back to the page, on a phone that doesn't know them", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
    const now = Date.now()
    open({ now })
    await findAndCheckIn(bea, "bea@example.com")
    cleanup()
    // My page, and Back: Next puts up the copy it has, from before.
    open({ now })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
    cleanup()
    cleanup()
    // Unless the server says that a leader has taken them off since.
    const { rerender } = open({ now, remembered: [bea] })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
    rerender(<CheckIn {...asOpened({ now: now + 60_000, remembered: [bea] })} />)
    expect(screen.getByRole("heading", { level: 1, name: "Hi, Bea!" })).toBeInTheDocument()
    cleanup()
    // Not once somebody has said that they aren't there yet, in another tab.
    window.localStorage.setItem("ctj-taken-back", "1")
    open({ now })
    expect(screen.getByRole("heading", { level: 1, name: "Who's checking in?" })).toBeInTheDocument()
    window.localStorage.clear()
    cleanup()
    // Whoever scans the code after that gets a page of their own.
    open({ now: now + 1 })
    expect(screen.getByRole("heading", { level: 1, name: "Who's checking in?" })).toBeInTheDocument()
  })

  it("doesn't ask to remember a friend after Back, on the phone of whoever checked them in", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
    const now = Date.now() + 5000
    open({ now })
    await findAndCheckIn(bea, "bea@example.com")
    expect(screen.getByText(/Should this phone remember you/)).toBeInTheDocument()
    await userEvent.click(button("Check in someone else"))
    await findAndCheckIn({ ...bea, id: "hannah", firstName: "Hannah" }, "hannah@example.com")
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()
    cleanup()
    open({ now })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Hannah!" })).toBeInTheDocument()
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()
  })

  it("offers today's event when this page was left open since another day", async () => {
    call.mockRejectedValueOnce(new ApiFailure("Christmas Fellowship was on Friday, Dec 25.", 409, "NOT_OPEN"))
    open({ remembered: [bea] })
    await userEvent.click(button("Yes, I'm here"))
    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Christmas Fellowship was on")
    expect(within(alert).getByRole("link", { name: "See what's on today" })).toHaveAttribute("href", "/attend")
  })

  it("goes to what's on now for the next person, when the last one's pass was on this phone since the event before", async () => {
    const goTo = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign: goTo })
    vi.stubGlobal("fetch", vi.fn(async () => new Response()))
    const now = Date.now()
    open({ leaderPhone: true, now, until: now + 6 * 60 * 60_000 })
    await findAndCheckIn(bea, "bea@example.com")
    await userEvent.click(button("Check in someone else"))
    expect(screen.getByRole("heading", { level: 1, name: "Who's with you?" })).toBeInTheDocument()
    await findAndCheckIn({ ...bea, id: "hannah", firstName: "Hannah" }, "hannah@example.com")
    vi.spyOn(Date, "now").mockReturnValue(now + 7 * 60 * 60_000)
    await userEvent.click(button("Check in someone else"))
    await waitFor(() => expect(goTo).toHaveBeenCalledWith("/attend?here=1"))
    expect(screen.queryByRole("heading", { name: "Who's with you?" })).toBeNull()
    vi.mocked(Date.now).mockRestore()
    vi.unstubAllGlobals()
  })

  it("stays here for the next person when there's no signal, because the browser would only have its own error page", async () => {
    const goTo = vi.fn()
    vi.stubGlobal("location", { ...window.location, assign: goTo })
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))))
    const now = Date.now()
    open({ leaderPhone: true, now, until: now + 60_000 })
    await findAndCheckIn(bea, "bea@example.com")
    vi.spyOn(Date, "now").mockReturnValue(now + 2 * 60_000)
    await userEvent.click(button("Check in someone else"))
    expect(await screen.findByRole("heading", { level: 1, name: "Who's with you?" })).toBeInTheDocument()
    expect(goTo).not.toHaveBeenCalled()
    vi.mocked(Date.now).mockRestore()
    vi.unstubAllGlobals()
  })

  it("has the pass as often as they come Back, also once the server has sent the page anew", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
    const now = Date.now() + 13_000
    open({ now })
    await findAndCheckIn(bea, "bea@example.com")
    cleanup()
    const { rerender } = open({ now })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
    // It asked for a new one, to see if that's still true. That's the one that Next has from then on.
    rerender(<CheckIn {...asOpened({ now: now + 500 })} />)
    cleanup()
    open({ now: now + 500 })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
  })

  it("only asks if a pass is still true when there's signal: without it Next would load all of the page, and the pass would be gone", async () => {
    vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
    const now = Date.now() + 17_000
    open({ now })
    await findAndCheckIn(bea, "bea@example.com")
    router.refresh.mockClear()
    for (const signal of [false, true]) {
      cleanup()
      const asked = vi.fn(async () => (signal ? new Response() : Promise.reject(new TypeError("Failed to fetch"))))
      vi.stubGlobal("fetch", asked)
      open({ now })
      await waitFor(() => expect(asked).toHaveBeenCalled())
      if (signal) await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1))
      else expect(router.refresh).not.toHaveBeenCalled()
      expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
    }
    vi.unstubAllGlobals()
  })

  it("has nobody's number left when a pass comes back with Back, for whoever holds the phone by then", async () => {
    const now = Date.now() + 9000
    open({ now, leaderPhone: true })
    call.mockResolvedValueOnce({ people: [{ ...bea, state: "attended", attendedAt: `${today}T07:12:00.000Z`, core: false }], registration: null })
    await userEvent.type(screen.getByLabelText("Email or cellphone number"), "0918 777 1234")
    await userEvent.click(button("Find me"))
    expect(await screen.findByRole("button", { name: "That's not me" })).toBeInTheDocument()
    cleanup()
    open({ now, leaderPhone: true })
    expect(screen.getByRole("heading", { level: 1, name: "You're in, Bea!" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "That's not me" })).toBeNull()
  })

  it("checks in only the siblings who are picked", async () => {
    open({ remembered: [bea, { ...bea, id: "kyla", firstName: "Kyla" }, { ...bea, id: "josh", firstName: "Josh" }] })
    expect(button("Pick someone first")).toBeDisabled()
    await userEvent.click(screen.getByRole("checkbox", { name: "Bea S." }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Josh S." }))
    call.mockResolvedValueOnce({ passes: [passFor(bea), passFor({ ...bea, id: "josh", firstName: "Josh" })] })
    await userEvent.click(button("Both of us are here"))
    expect(await screen.findAllByLabelText("Present")).toHaveLength(2)
    expect(bodyOf("/api/attend/check-in").memberIds).toEqual(["bea", "josh"])
  })

  it("shows the pass of someone who is already in, without asking or sending anything", () => {
    open({ remembered: [{ ...bea, state: "attended", attendedAt: `${today}T07:12:00.000Z` }], passes: [passFor(bea, { already: true })] })
    expect(screen.getByLabelText("Present")).toBeInTheDocument()
    expect(screen.getByText("You checked in at 3:12 PM.")).toBeInTheDocument()
    expect(call).not.toHaveBeenCalled()
  })
})

describe("the phone changing hands", () => {
  it("doesn't show a late reply to whoever pressed Back", async () => {
    let reply: (value: unknown) => void = () => {}
    call.mockResolvedValueOnce({ people: [{ ...bea, core: false }], registration: null })
    open()
    await userEvent.type(screen.getByLabelText("Email or cellphone number"), "bea@gmail.com")
    await userEvent.click(button("Find me"))
    call.mockReturnValueOnce(new Promise((resolve) => (reply = resolve)))
    await userEvent.click(await screen.findByRole("button", { name: "Yes, I'm here" }))

    act(() => window.history.back())
    await screen.findByRole("heading", { level: 1, name: "Who's checking in?" })
    await act(async () => reply({ passes: [passFor(bea)] }))
    expect(screen.queryByLabelText("Present")).toBeNull()
    expect(screen.getByLabelText("Email or cellphone number")).toHaveValue("")
  })

  it("starts clean for a companion", async () => {
    open()
    await findAndCheckIn(bea, "bea@gmail.com")
    await userEvent.click(button("Check in someone else"))
    expect(screen.getByRole("heading", { level: 1, name: "Who's with you?" })).toHaveFocus()
    expect(screen.getByLabelText("Email or cellphone number")).toHaveValue("")
    expect(screen.queryByText(/Bea/)).toBeNull()

    await userEvent.click(button("I'm new here"))
    for (const box of screen.getAllByRole("textbox")) expect(box).toHaveValue("")
  })

  it("forgets a half-finished card when a companion is next", async () => {
    open()
    await userEvent.click(button("I'm new here"))
    await userEvent.type(screen.getByLabelText("First name"), "Mika")
    act(() => window.history.back())
    await screen.findByLabelText("Email or cellphone number")
    await findAndCheckIn(bea, "bea@gmail.com")
    await userEvent.click(button("Check in someone else"))
    await userEvent.click(button("I'm new here"))
    expect(screen.getByLabelText("First name")).toHaveValue("")
    expect(screen.queryByText(/Mika/)).toBeNull()
  })

  it("offers to remember someone on their own phone, and only once", async () => {
    open()
    await findAndCheckIn(bea, "bea@gmail.com")
    call.mockResolvedValueOnce({ ok: true })
    await userEvent.click(button("Yes"))
    expect(await screen.findByText(/Next time it's just one tap/)).toBeInTheDocument()
    expect(bodyOf("/api/attend/remember")).toEqual({ memberIds: ["bea"] })

    await userEvent.click(button("Check in someone else"))
    act(() => window.history.back())
    await screen.findByLabelText("Present")
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()

    await userEvent.click(button("Check in someone else"))
    await findAndCheckIn({ ...bea, id: "kyla", firstName: "Kyla" }, "kyla@gmail.com")
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()
  })

  it("never offers that on a leader's phone", async () => {
    open({ leaderPhone: true })
    await findAndCheckIn(bea, "bea@gmail.com")
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()
  })
})

describe("a first-timer", () => {
  it("under 18 needs a guardian and their go-ahead", async () => {
    open({ isNew: true })
    expect(screen.queryByRole("group", { name: "Your parent or guardian" })).toBeNull()
    await fillCard({ age: 15 })
    const guardian = screen.getByRole("group", { name: "Your parent or guardian" })
    await userEvent.type(within(guardian).getByLabelText("Their name"), "Liza Reyes")
    await userEvent.type(within(guardian).getByLabelText("Their cellphone number"), "0917 555 0101")
    await userEvent.click(screen.getByRole("checkbox", { name: /okay for CTJCC Marikina/ }))
    await userEvent.click(button("I'm here"))

    const consent = screen.getByRole("checkbox", { name: /My parent or guardian knows/ })
    await waitFor(() => expect(consent).toHaveFocus())
    expect(consent).toHaveAccessibleDescription(/Ask or text them first, then check this box/)
    expect(call).not.toHaveBeenCalled()

    await userEvent.click(consent)
    call.mockResolvedValueOnce({ passes: [passFor({ id: "mika", firstName: "Mika", lastInitial: "R." }, { firstTime: true })] })
    await userEvent.click(button("I'm here"))
    expect(await screen.findByText("Your first time here. Welcome to CTJ!")).toBeInTheDocument()
    expect(bodyOf("/api/attend/register")).toMatchObject({
      guardianConsent: true,
      member: { emergency_contact_name: "Liza Reyes", emergency_contact_number: "0917 555 0101", contact_number: "" },
    })
  })

  it("under 12 is sent to a leader, and asked nothing more", async () => {
    open({ isNew: true })
    await fillCard({ age: 9 })
    expect(screen.getByText("Please find a leader at the door")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "I'm here" })).toBeNull()
    expect(screen.queryByLabelText("Your cellphone number")).toBeNull()
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("keeps their answers and the same id through a failed send", async () => {
    open({ isNew: true })
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Your cellphone number"), "0917 123 4567")
    await userEvent.click(screen.getByRole("checkbox", { name: /okay for CTJCC Marikina/ }))
    call.mockRejectedValueOnce(new ApiFailure("No signal. Check your connection and try again.", 0))
    await userEvent.click(button("I'm here"))
    expect(await screen.findByRole("alert")).toHaveTextContent("No signal")
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")

    // The phone dropped the tab in the background, and they came back to it.
    cleanup()
    open({ isNew: true })
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")
    expect(screen.getByLabelText("Year")).toHaveValue(born(24).year)
    call.mockResolvedValueOnce({ passes: [passFor({ id: "mika", firstName: "Mika", lastInitial: "R." })] })
    await userEvent.click(button("I'm here"))
    await screen.findByLabelText("Present")
    expect(bodyOf("/api/attend/register", 1)).toEqual(bodyOf("/api/attend/register", 0))
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("keeps their answers when it fails after they pressed Back", async () => {
    open()
    await userEvent.click(button("I'm new here"))
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Your cellphone number"), "0917 123 4567")
    await userEvent.click(screen.getByRole("checkbox", { name: /okay for CTJCC Marikina/ }))
    let fail: (reason: unknown) => void = () => {}
    call.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    await userEvent.click(button("I'm here"))
    act(() => window.history.back())
    await screen.findByRole("heading", { level: 1, name: "Who's checking in?" })
    await act(async () => fail(new ApiFailure("No signal.", 0)))

    await userEvent.click(button("I'm new here"))
    expect(screen.getByLabelText("First name")).toHaveValue("Mika")
    expect(screen.getByText(/We kept what/)).toHaveTextContent("Mika")
  })

  it("goes to the first thing that's missing", async () => {
    open({ isNew: true })
    await userEvent.click(button("I'm here"))
    await waitFor(() => expect(screen.getByLabelText("First name")).toHaveFocus())
    expect(screen.getByLabelText("First name")).toHaveAccessibleDescription("What's your first name?")
    expect(call).not.toHaveBeenCalled()
  })

  it("whose email is on file can go and check in with it", async () => {
    open({ isNew: true })
    await fillCard({ age: 24 })
    await userEvent.type(screen.getByLabelText("Your cellphone number"), "0917 123 4567")
    await userEvent.type(screen.getByLabelText(/^Email/), "mika@gmail.com")
    await userEvent.click(screen.getByRole("checkbox", { name: /okay for CTJCC Marikina/ }))
    call.mockRejectedValueOnce(new ApiFailure("Someone's already using that email.", 409, undefined, { field: "email" }))
    await userEvent.click(button("I'm here"))
    await waitFor(() => expect(screen.getByLabelText(/^Email/)).toHaveFocus())
    await userEvent.click(button(/That's me/))
    expect(await screen.findByLabelText("Email or cellphone number")).toHaveValue("mika@gmail.com")
  })
})
