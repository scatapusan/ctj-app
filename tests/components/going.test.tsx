// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
// The taps here come faster than any thumb. What stops those has its own tests: double-taps.test.tsx.
vi.mock("@/components/public/check-in/time-to-read", () => ({ TimeToRead: ({ children }: { children: React.ReactNode }) => children }))

import { Going } from "@/components/public/going"
import { ApiFailure } from "@/lib/api-client"
import type { KnownPerson } from "@/lib/api-types"
import { toast } from "@/lib/toast"

const EVENT = { id: "e1", name: "New Year Fellowship", day: "2027-01-24", startTime: "15:00:00", location: null, mode: "checkin", window: "upcoming", study: null } as const
const bea: KnownPerson = { id: "bea", firstName: "Bea", lastInitial: "S.", state: "none", attendedAt: null, arrival: null }

const show = (remembered: KnownPerson[], leaderPhone = false) =>
  render(<Going event={EVENT} today="2026-12-25" poster={<p>the event</p>} howMany={null} remembered={remembered} leaderPhone={leaderPhone} />)
const sent = () => api.mock.calls.filter(([url]) => url === "/api/attend/going").map(([, options]) => options.body)

beforeEach(() => {
  vi.clearAllMocks()
  api.mockResolvedValue({ ok: true })
})
afterEach(cleanup)

describe("I'm coming", () => {
  it("is one tap for someone this phone remembers, and turns the event into their pass", async () => {
    show([bea])
    expect(sent()).toEqual([]) // never just because the page opened
    await userEvent.click(screen.getByRole("button", { name: "I'm coming" }))
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["bea"], going: true, remember: false }])
    expect(await screen.findByText("Bea S.")).toBeInTheDocument()
    expect(screen.queryByText("the event")).toBeNull()
    // Signed up isn't the same as here.
    expect(screen.queryByText("PRESENT")).toBeNull()
    // The button they tapped is gone, so focus goes to the pass that replaced it.
    expect(screen.getByRole("listitem")).toHaveFocus()
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("See you on Sunday, Jan 24!")
  })

  it("lets them change their mind, with no questions asked", async () => {
    show([{ ...bea, state: "registered" }])
    await userEvent.click(screen.getByRole("button", { name: "I can't make it after all" }))
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["bea"], going: false, remember: false }])
    expect(await screen.findByText("the event")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("still says so when they come Back to the page, whose copy is from before", async () => {
    const page = (made: number, remembered: KnownPerson[]) =>
      render(<Going event={EVENT} today="2026-12-25" poster={<p>the event</p>} howMany={null} remembered={remembered} leaderPhone={false} page={`e1 ${made}`} />)
    const says = () => screen.getByRole("heading", { level: 1 }).textContent
    const coming = { ...bea, state: "registered" as const }
    page(1, [coming])
    await userEvent.click(screen.getByRole("button", { name: "I can't make it after all" }))
    await screen.findByText("the event")
    cleanup()
    page(1, [coming])
    expect(says()).toBe("It's on Sunday, Jan 24.")
    expect(screen.queryByText("Bea S.")).toBeNull()
    cleanup()
    // A new page starts with what the server knows.
    page(2, [coming])
    expect(says()).toBe("See you on Sunday, Jan 24!")
  })

  it("forgets everyone this phone knows, also those who are in already", async () => {
    const kyla = { memberId: "kyla", firstName: "Kyla", lastInitial: "E.", attendedAt: "2027-01-24T01:00:00Z", already: true, arrival: 1, group: null, firstTime: false }
    render(<Going event={EVENT} today="2027-01-24" poster={<p>the event</p>} howMany={null} remembered={[bea]} passes={[kyla]} leaderPhone={false} />)
    expect(screen.getByRole("link", { name: /Kyla E\./ })).toHaveAttribute("href", "/attend?event=e1&here=1&pass=kyla")
    await userEvent.click(screen.getByRole("button", { name: "Forget us on this phone" }))
    expect(api).toHaveBeenCalledWith("/api/attend/remember?memberId=bea&memberId=kyla", { method: "DELETE" })
    await waitFor(() => expect(screen.queryByText(/Kyla/)).toBeNull())
    expect(screen.queryByText(/Bea/)).toBeNull()
  })

  it("doesn't pretend it worked when it didn't", async () => {
    api.mockRejectedValue(new ApiFailure("No signal. Check your connection and try again.", 0))
    show([bea])
    await userEvent.click(screen.getByRole("button", { name: "I'm coming" }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByText("the event")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "I'm coming" })).toBeEnabled()
  })

  it("remembers a phone only when asked to, and never offers it on a leader's", async () => {
    api.mockImplementation(async (url: string) => (url.endsWith("/lookup") ? { people: [{ ...bea, core: false }], registration: null } : { ok: true }))
    const find = async () => {
      await userEvent.click(screen.getByRole("button", { name: "I'm coming" }))
      await userEvent.type(await screen.findByLabelText("Email or cellphone number"), "bea@example.com{Enter}")
      return screen.findByRole("button", { name: "Yes, I'm coming" })
    }
    show([])
    await userEvent.click(await find())
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["bea"], going: true, remember: false }])
    await waitFor(() => expect(screen.getByRole("listitem")).toHaveFocus())
    cleanup()
    show([], true)
    await find()
    expect(screen.queryByRole("checkbox")).toBeNull()
  })
})
