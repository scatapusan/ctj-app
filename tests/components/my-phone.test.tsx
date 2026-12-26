// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const { api, refresh } = vi.hoisted(() => ({ api: vi.fn(), refresh: vi.fn() }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { MyWalk } from "@/components/public/me/my-walk"
import type { KnownPerson } from "@/lib/api-types"

/**
 * Whoever opens My page every week shouldn't have to type their email first. A
 * phone that knows them asks for their PIN, and never for less than that.
 */
const person = (id: string, firstName: string, lastInitial: string): KnownPerson => ({ id, firstName, lastInitial, state: "none", attendedAt: null, arrival: null })
const HANNAH = person("11111111-1111-4111-8111-111111111111", "Hannah", "P.")
const KYLA = person("22222222-2222-4222-8222-222222222222", "Kyla", "E.")

type Call = [string, { method: string; body?: Record<string, unknown> }]
const sent = (path: string) => (api.mock.calls as Call[]).filter(([url]) => url.startsWith(path)).map(([url, { method, body }]) => ({ url, method, body }))

async function server(...[url, { body }]: Call) {
  if (url === "/api/attend/lookup") return { people: [{ ...HANNAH, core: false }], registration: null }
  if (url === "/api/attend/pin-setup") return { needed: false, asks: [], askLeader: false }
  if (url === "/api/attend/profile") {
    const { id, firstName } = body!.memberId === KYLA.id ? KYLA : HANNAH
    return { member: { id, first_name: firstName, last_name: "Surname", email: "someone@example.com" }, events: [], circle: null }
  }
  if (url.startsWith("/api/attend/remember")) return { ok: true }
  throw new Error(`unexpected ${url}`)
}
const button = (name: string) => screen.getByRole("button", { name })
async function typePin() {
  await userEvent.type(await screen.findByLabelText("Your PIN"), "7391{Enter}")
  await screen.findByRole("heading", { name: "Seminars" })
}

beforeEach(() => {
  api.mockReset().mockImplementation(server)
  window.scrollTo = () => undefined
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("asks the one person it knows for nothing but their PIN", async () => {
  render(<MyWalk today="2026-12-26" remembered={[HANNAH]} />)
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Hi, Hannah!")
  // It's where the tab leads, so the tabs are still there.
  expect(screen.getAllByRole("link", { name: "My page" })[0]).toHaveAttribute("aria-current", "page")
  await typePin()
  expect(sent("/api/attend/lookup")).toEqual([])
  expect(sent("/api/attend/profile")[0].body).toEqual({ memberId: HANNAH.id, pin: "7391" })
})

it("lets somebody else find themselves, and Back returns", async () => {
  render(<MyWalk today="2026-12-26" remembered={[HANNAH]} />)
  await userEvent.click(button("I'm not Hannah"))
  expect(screen.getByLabelText("Email or cellphone number")).toBeInTheDocument()
  expect(document.body).not.toHaveTextContent("Hannah")
  window.history.back()
  expect(await screen.findByRole("heading", { name: "Hi, Hannah!" })).toBeInTheDocument()
})

it("offers a family their names", async () => {
  render(<MyWalk today="2026-12-26" remembered={[HANNAH, KYLA]} />)
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Which one is you?")
  expect(screen.getByLabelText("Email or cellphone number")).toBeInTheDocument()
  await userEvent.click(button("Kyla E."))
  await typePin()
  expect(sent("/api/attend/profile")[0].body).toMatchObject({ memberId: KYLA.id })
})

it("remembers someone when they say so, once their page is open, and forgets them again", async () => {
  render(<MyWalk today="2026-12-26" remembered={[]} />)
  await userEvent.type(screen.getByLabelText("Email or cellphone number"), "hannah@example.com")
  await userEvent.click(button("Find me"))
  await typePin()
  await userEvent.click(button("Remember me"))
  expect(await screen.findByText("It remembers you, so you only need your PIN next time.")).toBeInTheDocument()
  expect(sent("/api/attend/remember")).toEqual([{ url: "/api/attend/remember", method: "POST", body: { memberIds: [HANNAH.id] } }])

  await userEvent.click(button("Lock"))
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Hi, Hannah!")
  await userEvent.click(button("Forget me on this phone"))
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Let's find you"))
  expect(sent("/api/attend/remember").at(-1)).toMatchObject({ url: `/api/attend/remember?memberId=${HANNAH.id}`, method: "DELETE" })
})
