// @vitest-environment jsdom
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))
vi.mock("@/lib/people-cookie", () => ({ rememberedIds: async () => [] }))
vi.mock("@/lib/public-events", () => ({
  getPublicEvents: async () => [
    { id: "retreat-1", name: "Summer Camp", day: "2099-04-10", startTime: null, location: null, mode: "retreat", window: "upcoming" },
  ],
}))

import MePage from "@/app/me/page"
import RetreatPage from "@/app/retreat/page"
import { CheckRow } from "@/components/ui/checkbox"
import { SteadyTaps } from "@/components/ui/steady-taps"

const HANNAH = { id: "hannah", firstName: "Hannah", lastInitial: "P.", state: "none", attendedAt: null, arrival: null, core: false }

/** A finger, at a place on the screen. */
const tap = (element: HTMLElement, y: number) => fireEvent.click(element, { detail: 1, clientX: 180, clientY: y })
const button = (name: string) => screen.getByRole("button", { name })
function lookUpHannah(name: string) {
  fireEvent.change(screen.getByLabelText("Email or cellphone number"), { target: { value: "hannah@example.com" } })
  tap(button(name), 400)
}

beforeEach(() => {
  api.mockReset().mockImplementation(async (url: string) =>
    url === "/api/attend/lookup" ? { people: [HANNAH], registration: null } : { needed: false, asks: [], askLeader: false },
  )
  window.scrollTo = () => undefined
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(cleanup)

describe("tapping twice to be sure", () => {
  it("doesn't press what has just come up on My page", async () => {
    render(await MePage())
    lookUpHannah("Find me")
    await screen.findByLabelText("Your PIN")
    tap(button("Open"), 405)
    expect(screen.queryByText("Type your PIN.")).not.toBeInTheDocument()
    // Somewhere else on the screen is another tap.
    tap(button("Open"), 520)
    expect(screen.getByText("Type your PIN.")).toBeInTheDocument()
  })

  it("doesn't press what has just come up on the retreat's sign-up", async () => {
    render(await RetreatPage({ searchParams: Promise.resolve({}) }))
    lookUpHannah("Continue")
    await screen.findByRole("heading", { name: "Hi, Hannah!" })
    tap(button("Sign me up"), 405)
    expect(screen.queryByText("Add your birthday.")).not.toBeInTheDocument()
    tap(button("Sign me up"), 620)
    expect(screen.getByText("Add your birthday.")).toBeInTheDocument()
  })
})

describe("two boxes checked one right after the other", () => {
  function Consents() {
    const [mine, setMine] = useState(false)
    const [theirs, setTheirs] = useState(false)
    return (
      <form>
        <CheckRow checked={mine} onCheckedChange={setMine}>
          Mine
        </CheckRow>
        <CheckRow checked={theirs} onCheckedChange={setTheirs}>
          Theirs
        </CheckRow>
      </form>
    )
  }

  it("are both checked", async () => {
    render(
      <SteadyTaps>
        <Consents />
      </SteadyTaps>,
    )
    tap(screen.getByRole("checkbox", { name: "Mine" }), 300)
    await new Promise((resolve) => setTimeout(resolve, 80)) // about as quick as two thumbs get
    tap(screen.getByRole("checkbox", { name: "Theirs" }), 380)
    expect(screen.getByRole("checkbox", { name: "Mine" })).toBeChecked()
    expect(screen.getByRole("checkbox", { name: "Theirs" })).toBeChecked()
  })
})
