// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { CheckIn, type CheckInProps } from "@/components/public/check-in/check-in"
import { Going } from "@/components/public/going"
import { api, ApiFailure } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"

/**
 * Whatever a phone was told, it can be told again: "forget me" wherever it shows
 * that it knows someone, and "I can't make it after all" on whichever phone and
 * whenever they come back to say so.
 */

const refresh = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<typeof import("@/lib/api-client")>()), api: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
// Taps here are quicker than people's. See double-taps.test.tsx.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))
vi.mock("@/components/public/check-in/time-to-read", () => ({ TimeToRead: ({ children }: { children: React.ReactNode }) => children }))

const call = vi.mocked(api)
const today = "2026-12-25"
const event: PublicEvent = { id: "e1", name: "Christmas Fellowship", day: today, startTime: null, location: null, mode: "checkin", window: "open", study: null }
const known = (firstName: string, more: Partial<KnownPerson> = {}): KnownPerson => ({
  id: firstName.toLowerCase(),
  firstName,
  lastInitial: "S.",
  state: "none",
  attendedAt: null,
  arrival: null,
  ...more,
})
const here = (firstName: string) => known(firstName, { state: "attended", attendedAt: `${today}T07:12:00Z` })
const passOf = (person: KnownPerson): PassInfo => ({
  memberId: person.id,
  firstName: person.firstName,
  lastInitial: person.lastInitial,
  attendedAt: `${today}T07:12:00Z`,
  already: false,
  arrival: 3,
  group: "youth",
  firstTime: false,
})
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const forgetting = () => call.mock.calls.filter(([, options]) => options?.method === "DELETE").map(([url]) => url)

beforeEach(() => {
  vi.clearAllMocks()
  call.mockResolvedValue({ ok: true })
  window.scrollTo = vi.fn()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("on the day", () => {
  const flow = (props: Partial<CheckInProps>) => (
    <CheckIn event={event} today={today} remembered={[]} passes={[]} next={null} leaderPhone={false} isNew={false} askInviter={false} {...props} />
  )
  const forgetAt = (list: KnownPerson[]) => flow({ remembered: list, passes: list.map(passOf) })

  it("someone shown their pass can still be forgotten, and isn't asked straight away whether to be remembered", async () => {
    const { rerender } = render(forgetAt([here("Bea")]))
    await userEvent.click(button("Forget me on this phone"))
    expect(forgetting()).toEqual(["/api/attend/remember?memberId=bea"])
    // The button is gone, so the cursor goes to what took its place.
    expect(screen.getByText("Done. This phone has forgotten you.")).toHaveFocus()
    // They still need the pass to get in.
    expect(screen.getByLabelText("Present")).toBeInTheDocument()

    expect(refresh).toHaveBeenCalled()
    rerender(flow({ remembered: [] }))
    expect(screen.queryByText(/Should this phone remember you/)).toBeNull()
  })

  it("only the ones whose passes are on screen are forgotten", async () => {
    const list = [here("Bea"), here("Kyla"), known("Josh")]
    render(forgetAt(list))
    await userEvent.click(button(/^Bea S\./))
    await userEvent.click(button("Forget me on this phone"))
    expect(forgetting()).toEqual(["/api/attend/remember?memberId=bea"])
    cleanup()
    render(forgetAt(list.slice(0, 2)))
    await userEvent.click(button("Forget us on this phone"))
    expect(forgetting().at(-1)).toBe("/api/attend/remember?memberId=bea&memberId=kyla")
  })

  it("stay forgotten when somebody comes Back, though Next still has the page with their name on it", async () => {
    const names = () => ["Bea", "Kyla"].filter((name) => screen.queryAllByText(new RegExp(name)).length > 0)
    // By their pass, and by the question. It was on weak signal, so the page never came anew.
    for (const [now, list] of [[1, [here("Bea")]], [2, [known("Bea")]]] as const) {
      const page = () => flow({ now, remembered: [...list], passes: list.filter(({ state }) => state === "attended").map(passOf) })
      render(page())
      expect(names()).toEqual(["Bea"])
      await userEvent.click(button("Forget me on this phone"))
      cleanup()
      render(page())
      expect(names(), String(now)).toEqual([])
      expect(screen.getByRole("heading", { level: 1, name: "Who's checking in?" })).toBeInTheDocument()
      cleanup()
    }
    // The phone still knows her sister.
    const sisters = [here("Bea"), known("Kyla")]
    const page = () => flow({ now: 3, remembered: sisters, passes: [passOf(sisters[0])] })
    render(page())
    await userEvent.click(button(/^Bea S\./))
    await userEvent.click(button("Forget me on this phone"))
    cleanup()
    render(page())
    expect(names()).toEqual(["Kyla"])
  })

  it("a yes on a friend's phone can be taken back at once", async () => {
    render(flow({ remembered: [] }))
    call.mockResolvedValueOnce({ people: [{ ...known("Bea"), core: false }], registration: null })
    await userEvent.type(screen.getByLabelText("Email or cellphone number"), "bea@example.com{Enter}")
    call.mockResolvedValueOnce({ passes: [passOf(known("Bea"))] })
    await userEvent.click(await screen.findByRole("button", { name: "Yes, I'm here" }))
    await userEvent.click(await screen.findByRole("button", { name: "Yes" }))
    expect(await screen.findByText("Done. Next time it's just one tap.")).toHaveFocus()
    await userEvent.click(button("Forget me on this phone"))
    expect(forgetting()).toEqual(["/api/attend/remember?memberId=bea"])
    expect(await screen.findByText("Okay, this phone won't remember you.")).toHaveFocus()
  })

  it("says so when it didn't work, instead of pretending", async () => {
    call.mockRejectedValue(new ApiFailure("No signal. Check your connection and try again.", 0))
    render(forgetAt([here("Bea")]))
    await userEvent.click(button("Forget me on this phone"))
    expect(toast.error).toHaveBeenCalledWith("No signal. Check your connection and try again.")
    expect(screen.queryByText(/has forgotten you/)).toBeNull()
    expect(button("Forget me on this phone")).toBeEnabled()
  })
})

describe("before the day", () => {
  const upcoming: PublicEvent = { ...event, name: "New Year Fellowship", day: "2027-01-24", window: "upcoming" }
  const show = (remembered: KnownPerson[], leaderPhone = false) =>
    render(<Going event={upcoming} today={today} poster={<p>the event</p>} howMany={null} remembered={remembered} leaderPhone={leaderPhone} />)
  const sent = () => call.mock.calls.filter(([url]) => url === "/api/attend/going").map(([, options]) => options!.body)

  async function lookUp(person: KnownPerson) {
    await userEvent.click(button("I'm coming"))
    call.mockResolvedValueOnce({ people: [{ ...person, core: false }], registration: null })
    await userEvent.type(await screen.findByLabelText("Email or cellphone number"), "kyla@example.com{Enter}")
    return within(await screen.findByRole("dialog", { name: "Is this you?" }))
  }

  it("an event's page that greets someone by name can forget them", async () => {
    show([known("Bea", { state: "registered" })])
    await userEvent.click(button("Forget me on this phone"))
    expect(forgetting()).toEqual(["/api/attend/remember?memberId=bea"])
    expect(screen.queryByText(/Bea/)).toBeNull()
    expect(screen.queryByRole("button", { name: /Forget/ })).toBeNull()
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    // It's the phone that forgot. They're still expected.
    expect(sent()).toEqual([])
  })

  it("isn't offered to people this phone doesn't know", () => {
    show([])
    expect(screen.queryByRole("button", { name: /Forget/ })).toBeNull()
  })

  it("someone who said yes from another phone is told so, and can still say they can't come", async () => {
    show([])
    const sheet = await lookUp(known("Kyla", { state: "registered" }))
    expect(sheet.getByText("You've already told us you're coming.")).toBeInTheDocument()
    await userEvent.click(sheet.getByRole("button", { name: "I can't make it after all" }))
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["kyla"], going: false, remember: false }])
    expect(toast.success).toHaveBeenCalledWith("Got it. Kyla isn't coming.", { description: "If plans change, just tap I'm coming again." })
    // Her name doesn't stay behind on a phone that never knew her.
    expect(screen.queryByText(/Kyla/)).toBeNull()
    expect(button("I'm coming")).toBeInTheDocument()
  })

  it("gets a page that says so when it's over and this one hadn't noticed", async () => {
    const loadAgain = vi.fn()
    const { location } = window
    vi.stubGlobal("location", new Proxy({}, { get: (_, name) => (name === "reload" ? loadAgain : Reflect.get(location, name)) }))
    call.mockRejectedValue(new ApiFailure("This event is over.", 409, "OVER"))
    show([known("Bea", { state: "registered" })])
    await userEvent.click(button("I can't make it after all"))
    expect(toast.error).toHaveBeenCalledWith("This event is over.")
    expect(loadAgain).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it("or can have their pass, without signing up twice", async () => {
    show([])
    const sheet = await lookUp(known("Kyla", { state: "registered" }))
    await userEvent.click(sheet.getByRole("button", { name: "Show my pass" }))
    expect(await screen.findByText("Kyla S.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("See you on Sunday, Jan 24!")
  })

  it("offers no way back to someone who hasn't said anything yet", async () => {
    show([])
    const sheet = await lookUp(known("Kyla"))
    expect(sheet.queryByText(/already told us/)).toBeNull()
    expect(sheet.queryByRole("button", { name: "I can't make it after all" })).toBeNull()
  })

  it("tells a friend who isn't on file that they can just come", async () => {
    show([])
    await userEvent.click(button("I'm coming"))
    call.mockResolvedValueOnce({ people: [], registration: null })
    await userEvent.type(await screen.findByLabelText("Email or cellphone number"), "new.friend@example.com{Enter}")
    const answer = (await screen.findByRole("heading", { name: "We can't find you" })).parentElement!
    expect(answer).toHaveTextContent("First time? You don't need to sign up. Just come.")
  })
})
