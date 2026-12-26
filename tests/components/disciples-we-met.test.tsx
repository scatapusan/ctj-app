// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

type Said = { kind: string; message: string; description?: string; action?: { label: string; onClick: () => void } }
const toasts = vi.hoisted(() => [] as Said[])
vi.mock("@/lib/toast", () => {
  const note = (kind: string) => (message: string, options?: Omit<Said, "kind" | "message">) => void toasts.push({ kind, message, ...options })
  return { toast: { success: note("success"), error: note("error"), info: note("info"), warning: note("warning") } }
})
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
// Nothing has a place on the screen in here, so every tap would be a second tap on the same spot.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { LifelinePage } from "@/components/admin/disciples/lifeline-page"
import type { DisciplesResponse, Lifeline } from "@/lib/api-types"
import { asLeader, aServer, DATA, dialog, once, said, server, tap } from "../helpers/disciples-page"
import { aMeeting } from "../helpers/disciples"

beforeEach(() => {
  toasts.length = 0
  Element.prototype.scrollIntoView = () => {}
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** The Concepcion Lifeline, on Paolo's phone. It's Saturday, December 26. */
const withLifeline = (more: Partial<Lifeline & { met: DisciplesResponse["lifelines"][number]["met"] }>): DisciplesResponse => ({
  ...DATA,
  lifelines: DATA.lifelines.map((one) => (one.id === "concepcion" ? { ...one, ...more } : one)),
})
async function open(data = DATA) {
  aServer({ "/api/admin/disciples": data })
  asLeader(<LifelinePage id="concepcion" origin="https://ctj.test" />)
  await screen.findByRole("heading", { name: "Concepcion Lifeline" })
}
const inSheet = (name: string | RegExp) => within(dialog()).getByRole("button", { name })
const day = () => within(dialog()).getByRole("group", { name: "Which day?" }).querySelector("[aria-pressed=true]")!.textContent
const save = () => tap(/^Save/, dialog())

describe("we met, at a Lifeline", () => {
  it("is who was there and this week's lesson, with the leader there already", async () => {
    await open()
    await tap("We met")
    expect(day()).toBe("Today")
    expect(inSheet(/^Save/)).toHaveTextContent("Save, 1 was there")
    // Whoever holds the phone first, then who leads, then by name.
    const tiles = within(dialog()).getAllByRole("button", { pressed: undefined }).filter((button) => button.closest("ul")).map((button) => button.textContent)
    expect(tiles.map((text) => text!.replace(/^[A-Z]{2}/, ""))).toEqual(["YouPao", "JoshMagno", "NateRobles", "ZekeTan"])
    await tap("Everyone was there", dialog())
    await tap(/Zeke/, dialog())
    await save()
    expect(screen.getByText(/^You met today/)).toHaveTextContent("You met today. 3 were there, and you read John 15:1-11.")
    await once(() => expect(toasts).toMatchObject([{ message: "Concepcion Lifeline met today", description: "3 were there, John 15:1-11" }]))
    expect(server.saved.map(said)).toEqual([
      ["POST", "meetups", { day: "2026-12-26", lifelineId: "concepcion", people: ["paolo", "joshua", "nathaniel"], studyId: "the-vine", passage: "John 15:1-11" }],
    ])
  })

  it("is about last night on the morning after, unless last night is on file", async () => {
    await open(withLifeline({ day: 5 }))
    await tap("We met")
    expect(day()).toBe("Yesterday")
    cleanup()
    await open(withLifeline({ day: 5, met: [aMeeting("friday", "2026-12-25", ["paolo"], { lifelineId: "concepcion" })] }))
    await tap("We met")
    expect(day()).toBe("Today")
  })

  it("reads a passage however it was typed, and nothing is an answer too", async () => {
    await open()
    await tap("We met")
    await tap("Change", dialog())
    await userEvent.type(screen.getByLabelText("Any passage"), "jhon 99")
    await tap("Use it", dialog())
    expect(screen.getByText(/We couldn't find that/)).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText("Any passage"))
    await userEvent.type(screen.getByLabelText("Any passage"), "jn 3:16-18")
    await tap("Use it", dialog())
    expect(dialog()).toHaveTextContent("John 3:16-18")
    await save()
    await once(() => expect(server.saved.at(-1)!.body).toMatchObject({ studyId: null, passage: "John 3:16-18" }))

    await tap("Change who was there")
    await tap("Change", dialog())
    // The lesson they read last week says so.
    expect(inSheet(/The way/)).toHaveTextContent("You read this on Dec 19")
    await tap("Nothing this time", dialog())
    await save()
    await once(() => expect(server.saved.at(-1)!.body).toMatchObject({ id: server.saved[0].body!.id, studyId: null, passage: null }))
  })

  it("takes in someone on file who came for the first time, together with the meeting", async () => {
    await open()
    await tap("We met")
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), "tim")
    await userEvent.click(await within(dialog()).findByRole("button", { name: /Timothy/ }))
    expect(inSheet(/Tim/)).toHaveAttribute("aria-pressed", "true")
    expect(server.saved).toEqual([])
    await save()
    await once(() => expect(server.saved.map(said)).toEqual([["POST", "meetups", expect.objectContaining({ people: ["paolo", "timothy"], join: ["timothy"] })]]))
    expect(screen.getByRole("heading", { name: "Who's in it 5" })).toBeInTheDocument()
  })
})

describe("someone new", () => {
  const add = async (typed: string) => {
    await tap("We met")
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), typed)
    await tap("Add someone new", dialog())
  }

  it("needs a name, starts from what was typed, and goes on file with the meeting", async () => {
    await open()
    await add("dodong")
    expect(screen.getByLabelText("First name")).toHaveValue("Dodong")
    await tap("Add them", dialog())
    expect(screen.getByText("Type their last name.")).toBeInTheDocument()
    expect(screen.getByLabelText("Last name")).toHaveFocus()
    await userEvent.type(screen.getByLabelText("Last name"), "Salazar")
    await tap("Add them", dialog())
    expect(await within(dialog()).findByRole("button", { name: /Dodong/ })).toHaveAttribute("aria-pressed", "true")
    // So far it was only a question.
    const member = { first_name: "Dodong", last_name: "Salazar", contact_number: null }
    expect(server.saved.map(said)).toEqual([["POST", "members", { ask: true, member }]])
    await save()
    await once(() => expect(server.saved).toHaveLength(2))
    const { people, join, newcomers } = server.saved[1].body as { people: string[]; join: string[]; newcomers: { id: string }[] }
    expect(newcomers).toEqual([{ id: expect.stringMatching(/^[0-9a-f-]{36}$/), ...member }])
    expect([people, join]).toEqual([["paolo", newcomers[0].id], [newcomers[0].id]])
    expect(screen.getByRole("button", { name: /Dodong.*Last there today/ })).toBeInTheDocument()
  })

  it("asks when they may be on file already, and takes no for an answer", async () => {
    await open()
    const maybe = { status: 409, json: { error: "Someone like this is already on file.", code: "MAYBE_SAME", people: [{ memberId: "timothy", name: "Timothy Garcia-Uy", nickname: "Tim", lastSeen: null }] } }
    server.instead = ({ url }) => (url === "/api/admin/members" ? maybe : null)
    await add("Timothy Garcia")
    await tap("Add them", dialog())
    expect(await screen.findByRole("alert")).toHaveTextContent("Timothy Garcia may already be on file. Is this them?")
    await tap("No, someone new", dialog())
    expect(await within(dialog()).findByRole("button", { name: /Timothy.*Garcia.*New here/ })).toHaveAttribute("aria-pressed", "true")

    // The next one really is Tim.
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), "Timothy Garcia")
    await tap("Add someone new", dialog())
    await tap("Add them", dialog())
    await userEvent.click(await screen.findByRole("button", { name: "That's them: Timothy Garcia-Uy" }))
    expect(inSheet(/Garcia-Uy/)).toHaveAttribute("aria-pressed", "true")
    expect(server.saved.map(({ url }) => url)).toEqual(["/api/admin/members", "/api/admin/members"])
    await save()
    await once(() => expect(server.saved.at(-1)!.body).toMatchObject({ people: ["paolo", expect.any(String), "timothy"], newcomers: [{ last_name: "Garcia" }] }))
  })
})

describe("a meeting on file", () => {
  /** What's on the screen is this phone's own work: the server is slow to say it again. */
  const slowToAnswer = () => void (server.instead = ({ method }) => (method === "GET" ? new Promise(() => {}) : null))

  it("can be put right, and says what changed for whoever wasn't there after all", async () => {
    await open()
    slowToAnswer()
    await tap("Change Dec 19")
    expect(within(dialog()).getByText("Change this meeting")).toBeInTheDocument()
    expect(inSheet(/Nate/)).toHaveAttribute("aria-pressed", "true")
    await tap(/Nate/, dialog())
    await save()
    await once(() => expect(server.saved.map(said)).toEqual([["POST", "meetups", expect.objectContaining({ day: "2026-12-19", people: ["paolo", "joshua"], studyId: "the-way" })]]))
    expect(server.saved[0].body!.id).toBe("dec-19")
    expect(screen.getByRole("button", { name: /Nate/ })).toHaveTextContent("No record yet")
  })

  it("can be removed, and put back", async () => {
    await open()
    slowToAnswer()
    await tap("Change Dec 19")
    await tap(/This didn't happen/, dialog())
    expect(screen.getByText(/No record yet\. After you meet, tap We met/)).toBeInTheDocument()
    await once(() => expect(screen.getByRole("heading", { name: "When you met" })).toHaveFocus())
    await once(() => expect(toasts).toMatchObject([{ message: "Meeting removed" }]))
    toasts[0].action!.onClick()
    expect(await screen.findByRole("button", { name: "Change Dec 19" })).toBeInTheDocument()
    await once(() => expect(server.saved.map(({ method, body, url }) => [method, body?.id ?? url.split("/").pop()])).toEqual([["DELETE", "dec-19"], ["POST", "dec-19"]]))
  })

  it("is changed by whoever leads the Lifeline, whoever recorded it and an admin, and by nobody else", async () => {
    aServer({ "/api/admin/disciples": withLifeline({ met: [aMeeting("m", "2026-12-19", ["paolo"], { lifelineId: "concepcion", ledBy: "joshua", recordedBy: "joshua" })] }) })
    for (const [memberId, role, may] of [["paolo", "core", true], ["joshua", "core", true], ["hannah", "admin", true], ["hannah", "core", false], ["nathaniel", "core", false]] as const) {
      asLeader(<LifelinePage id="concepcion" origin="https://ctj.test" />, { memberId, role })
      expect(await screen.findByText("Sat, Dec 19")).toBeInTheDocument()
      expect(screen.queryAllByRole("button", { name: /^Change Dec 19/ }), `${memberId}, ${role}`).toHaveLength(may ? 1 : 0)
      cleanup()
    }
  })

  it("that another leader recorded first says so, and opens again instead of trying the same thing", async () => {
    await open()
    server.instead = ({ url }) => (url.endsWith("/meetups") ? { status: 409, json: { error: "Someone already recorded that day for this Lifeline. Pick another day, or ask them to change it." } } : null)
    await tap("We met")
    await save()
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved: Concepcion Lifeline", action: { label: "Open it" } }]))
    // This phone didn't know about it, so it asks again.
    await once(() => expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/admin/disciples")).toHaveLength(2))
    toasts[0].action!.onClick()
    expect(await screen.findByRole("dialog")).toHaveTextContent("Someone already recorded that day")
  })
})
