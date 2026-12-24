// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

import { Going } from "@/components/public/going"
import { ApiFailure } from "@/lib/api-client"
import type { KnownPerson } from "@/lib/api-types"
import { toast } from "@/lib/toast"

const EVENT = { id: "e1", name: "New Year Fellowship", day: "2027-01-24", startTime: "15:00:00", location: null, mode: "checkin", window: "upcoming" } as const
const bea: KnownPerson = { id: "bea", firstName: "Bea", lastInitial: "S.", state: "none", attendedAt: null, arrival: null }

const show = (remembered: KnownPerson[], leaderPhone = false) =>
  render(<Going event={EVENT} today="2026-12-25" poster={<p>the event</p>} howMany={null} remembered={remembered} leaderPhone={leaderPhone} />)
const sent = () => api.mock.calls.filter(([url]) => url === "/api/attend/going").map(([, options]) => options.body)

beforeEach(() => {
  vi.clearAllMocks()
  api.mockResolvedValue({ ok: true })
})
afterEach(cleanup)

describe("pupunta ako", () => {
  it("is one tap for someone this phone remembers, and turns the event into their pass", async () => {
    show([bea])
    expect(sent()).toEqual([]) // never just because the page opened
    await userEvent.click(screen.getByRole("button", { name: "Pupunta ako" }))
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["bea"], going: true, remember: false }])
    expect(await screen.findByText("Bea S.")).toBeInTheDocument()
    expect(screen.queryByText("the event")).toBeNull()
    // Signed up isn't the same as here.
    expect(screen.queryByText("PRESENT")).toBeNull()
    // The button they tapped is gone, so focus goes to the pass that replaced it.
    expect(screen.getByRole("listitem")).toHaveFocus()
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Kita-kits sa Linggo, Jan 24!")
  })

  it("lets them change their mind, with no questions asked", async () => {
    show([{ ...bea, state: "registered" }])
    await userEvent.click(screen.getByRole("button", { name: "Hindi na pala makakapunta" }))
    expect(sent()).toEqual([{ eventId: "e1", memberIds: ["bea"], going: false, remember: false }])
    expect(await screen.findByText("the event")).toBeInTheDocument()
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("doesn't pretend it worked when it didn't", async () => {
    api.mockRejectedValue(new ApiFailure("No signal. Check your connection and try again.", 0))
    show([bea])
    await userEvent.click(screen.getByRole("button", { name: "Pupunta ako" }))
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(screen.getByText("the event")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Pupunta ako" })).toBeEnabled()
  })

  it("remembers a phone only when asked to, and never offers it on a leader's", async () => {
    api.mockImplementation(async (url: string) => (url.endsWith("/lookup") ? { people: [{ ...bea, core: false }], registration: null } : { ok: true }))
    const find = async () => {
      await userEvent.click(screen.getByRole("button", { name: "Pupunta ako" }))
      await userEvent.type(await screen.findByLabelText("Email o cellphone number"), "bea@example.com{Enter}")
      return screen.findByRole("button", { name: "Oo, pupunta ako" })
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
