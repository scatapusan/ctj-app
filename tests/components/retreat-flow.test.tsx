// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { RetreatFlow } from "@/components/public/retreat/retreat-flow"

const EVENT = {
  id: "retreat-1",
  name: "Summer Camp",
  day: "2027-04-10",
  startTime: "08:00:00",
  location: "Tanay",
  mode: "retreat",
  window: "upcoming",
  study: null,
} as const

const person = (firstName: string, state: "none" | "registered") => ({
  id: firstName.toLowerCase(),
  firstName,
  lastInitial: "E.",
  state,
  attendedAt: null,
  arrival: null,
  core: false,
})
/** Who the shared number finds, and what the server says to a sign-up. */
let found: ReturnType<typeof person>[]
let reply: Record<string, unknown>

const tap = (name: string) => userEvent.click(screen.getByRole("button", { name }))
async function lookUp() {
  await userEvent.type(screen.getByLabelText("Email or cellphone number"), "0917 555 0470")
  await tap("Continue")
}
const atTheStart = () => screen.findByRole("heading", { name: "Are you joining?" })

async function signUpKyle() {
  await userEvent.type(await screen.findByLabelText("First name"), "Kyle")
  await userEvent.type(screen.getByLabelText("Last name"), "Evangelista")
  fireEvent.change(screen.getByLabelText("Day"), { target: { value: "5" } })
  fireEvent.change(screen.getByLabelText("Month"), { target: { value: "1" } })
  fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2010" } })
  await userEvent.type(screen.getByLabelText("Their name"), "Mrs. Evangelista")
  await userEvent.type(screen.getByLabelText("Their cellphone number"), "0918 555 0610")
  for (const box of screen.getAllByRole("checkbox")) await userEvent.click(box)
  await tap("Sign me up")
}

beforeEach(() => {
  found = []
  reply = { ok: true, memberId: "kyle", firstName: "Kyle", known: false, attendedAt: null }
  api.mockReset().mockImplementation(async (url: string) =>
    url === "/api/attend/lookup"
      ? { people: found, registration: { category: "youth", is_core: false, has_baby_photo: false, has_guardian: true } }
      : reply,
  )
  sessionStorage.clear()
  window.scrollTo = () => undefined
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  render(<RetreatFlow event={EVENT} today="2026-12-25" walkIn={null} />)
})
afterEach(cleanup)

describe("signing up on a phone that brothers and sisters share", () => {
  it("offers a way in from the start, to someone with nothing to look up", async () => {
    expect(screen.getByText(/even without your own email or number/)).toBeInTheDocument()
    await tap("I'm new here")
    expect(await screen.findByRole("heading", { name: "Great, join us!" })).toBeInTheDocument()
  })

  it("lets him say he isn't his sister, before anything is sent", async () => {
    found = [person("Kyla", "none")]
    await lookUp()
    expect(await screen.findByRole("heading", { name: "Hi, Kyla!" })).toBeInTheDocument()
    await tap("That's not me")
    await atTheStart()
    await tap("I'm new here")
    await signUpKyle()
    expect(await screen.findByRole("heading", { name: "You're signed up, Kyle!" })).toBeInTheDocument()
    const body = api.mock.calls.at(-1)![1].body
    expect(body).not.toHaveProperty("memberId")
    expect(body.member.first_name).toBe("Kyle")
  })

  it("doesn't leave him stuck on her pass when she's signed up already", async () => {
    found = [person("Kyla", "registered")]
    await lookUp()
    expect(await screen.findByRole("heading", { name: "You're signed up, Kyla!" })).toBeInTheDocument()
    await tap("That's not me")
    await atTheStart()

    await tap("I'm new here")
    await signUpKyle()
    await screen.findByRole("heading", { name: "You're signed up, Kyle!" })
    // This one he has only just filled in himself.
    expect(screen.queryByRole("button", { name: "That's not me" })).not.toBeInTheDocument()
    await tap("Sign up someone else")
    await atTheStart()
  })
})

describe("someone new who turns out to be on file", () => {
  it("is told that what they typed about themselves wasn't kept", async () => {
    reply = { ...reply, known: true }
    await tap("I'm new here")
    await signUpKyle()
    await screen.findByRole("heading", { name: "You're signed up, Kyle!" })
    expect(screen.getByText(/we kept the details we had/)).toBeInTheDocument()
  })
})
