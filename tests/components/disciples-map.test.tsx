// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

type Said = { kind: string; message: string; action?: { label: string; onClick: () => void }; other?: { label: string; onClick: () => void } }
const toasts = vi.hoisted(() => [] as Said[])
vi.mock("@/lib/toast", () => {
  const note = (kind: string) => (message: string, options?: Omit<Said, "kind" | "message">) => void toasts.push({ kind, message, ...options })
  return { toast: { success: note("success"), error: note("error"), info: note("info"), warning: note("warning") } }
})
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { Disciples } from "@/components/admin/disciples/disciples"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { asLeader, aServer, DATA, dialog, once, said, server, tap } from "../helpers/disciples-page"

/** Josh was talked with this week, Zeke a month ago, and Kyla not yet. */
const lately: Record<string, Partial<DisciplePerson>> = {
  joshua: { talked: { day: "2026-12-23", how: "called", by: "paolo" }, study: { day: "2026-12-19", at: "Concepcion Lifeline" } },
  ezekiel: { talked: { day: "2026-11-26", how: "messaged", by: "hannah" }, study: { day: "2026-10-31", at: "Barkada Night" } },
}
const WITH_TALKS: DisciplesResponse = { ...DATA, people: DATA.people.map((person) => ({ ...person, ...lately[person.memberId] })) }

/** What's under the finger or the mouse. In here nothing has a place. */
let under: Element | null

beforeEach(() => {
  toasts.length = 0
  under = null
  document.elementFromPoint = () => under
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T17:00:00+08:00") })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(view: "map" | "mine", data: DisciplesResponse = WITH_TALKS) {
  window.history.replaceState(null, "", view === "map" ? "/admin/disciples?view=map" : "/admin/disciples")
  aServer({ "/api/admin/disciples": data })
  asLeader(<Disciples origin="https://ctj.test" />)
  await screen.findByRole("heading", { name: view === "map" ? /No discipler yet/ : "Your disciples" })
}
const web = (name: string | RegExp) => screen.getByRole("region", { name })
const someone = (name: RegExp, inside: HTMLElement = document.body) => within(inside).getByRole("button", { name })
const pointer = (type: string, on: Element | Window, at: { x: number; y: number }, how: "mouse" | "touch") =>
  // jsdom has no PointerEvent of its own with these on it.
  fireEvent(on, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: at.x, clientY: at.y }), { pointerId: 1, isPrimary: true, pointerType: how }))
const place = (memberId: string) => document.querySelector(`[data-give-to="${memberId}"]`)

/** Pull with a mouse, and let go over whoever has this id. */
async function drag(from: Element, onto: string) {
  pointer("pointerdown", from, { x: 10, y: 10 }, "mouse")
  pointer("pointermove", window, { x: 40, y: 40 }, "mouse")
  await once(() => expect(place(onto)).toBeInTheDocument())
  under = place(onto)
  pointer("pointermove", window, { x: 200, y: 200 }, "mouse")
  pointer("pointerup", window, { x: 200, y: 200 }, "mouse")
}

describe("the map", () => {
  it("has a web for everyone who disciples someone, mine first, and says how long ago they talked", async () => {
    await open("map")
    expect(screen.getAllByRole("region", { name: /disciples?$/ }).map((one) => one.getAttribute("aria-label"))).toEqual(["You: 2 disciples", "Hannah: 1 disciple"])
    const mine = web(/^You/)
    expect(someone(/Josh/, mine)).toHaveTextContent(/last talked with: 3 days/)
    expect(someone(/Zeke/, mine)).toHaveTextContent(/last talked with: 4 weeks/)
    expect(someone(/Kyla/, web(/^Hannah/))).toHaveTextContent(/last talked with: No record/)
  })

  it("has whoever nobody disciples yet, and a leader isn't waiting for one", async () => {
    await open("map")
    const waiting = web(/No discipler yet/)
    expect(waiting).toHaveTextContent(/No discipler yet 5/)
    expect(within(waiting).getAllByRole("button").map((one) => one.textContent!.replace(/last talked.*/, ""))).toEqual(expect.arrayContaining(["CNChloe", "TGTim"]))
    expect(within(waiting).queryByRole("button", { name: /You|Pao/ })).not.toBeInTheDocument()
  })

  it("points out who hasn't been talked with, and says that it's about what's on record", async () => {
    await open("map")
    await tap("Not talked with lately")
    expect(screen.getByText("2 people have no talk on record in the last two weeks. Look for the yellow rings.")).toBeInTheDocument()
    const ring = (name: RegExp) => someone(name).querySelector('[class*="ring-primary"]') !== null
    expect([ring(/Josh/), ring(/Zeke/), ring(/Kyla/)]).toEqual([false, true, true])
    await tap("No Bible study lately")
    expect([ring(/Josh/), ring(/Zeke/), ring(/Kyla/)]).toEqual([false, true, true])
  })
})

describe("moving someone", () => {
  it("is dragging them to somebody else, which asks first when they're taken from someone", async () => {
    await open("map")
    await drag(someone(/Kyla/), "paolo")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Move Kyla to you\?.*Hannah Pascual disciples Kyla now/)
    await tap("Move Kyla")
    await once(() => expect(web(/^You/)).toHaveAccessibleName("You: 3 disciples"))
    // Hannah has nobody now, and isn't a core leader, so she's one of those without a discipler.
    expect(screen.queryByRole("region", { name: /^Hannah/ })).not.toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([["POST", "disciples", { disciplerId: "paolo", discipleId: "kyla", kind: "disciple", insteadOf: "hannah" }]]))
    toasts[0].action!.onClick()
    await once(() => expect(web(/^Hannah/)).toHaveAccessibleName("Hannah: 1 disciple"))
  })

  it("doesn't ask when nobody disciples them yet", async () => {
    await open("map")
    await drag(someone(/Tim/, web(/No discipler yet/)), "hannah")
    await once(() => expect(web(/^Hannah/)).toHaveAccessibleName("Hannah: 2 disciples"))
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
  })

  it("changes nothing when they're dropped beside everyone, on themselves, or put back with Escape", async () => {
    await open("map")
    const kyla = someone(/Kyla/)
    pointer("pointerdown", kyla, { x: 10, y: 10 }, "mouse")
    pointer("pointermove", window, { x: 60, y: 60 }, "mouse")
    await once(() => expect(place("paolo")).toBeInTheDocument())
    // Nobody can be given to whoever has them already.
    expect(place("hannah")).toBeNull()
    pointer("pointerup", window, { x: 60, y: 60 }, "mouse")
    await once(() => expect(place("paolo")).toBeNull())

    pointer("pointerdown", kyla, { x: 10, y: 10 }, "mouse")
    pointer("pointermove", window, { x: 60, y: 60 }, "mouse")
    await once(() => expect(place("paolo")).toBeInTheDocument())
    under = place("paolo")
    fireEvent.keyDown(window, { key: "Escape" })
    pointer("pointerup", window, { x: 200, y: 200 }, "mouse")
    await act(async () => {})
    expect([server.saved, screen.queryByRole("alertdialog")]).toEqual([[], null])
  })

  it("works with a finger: a swipe scrolls, and a longer touch brings everyone who can take them", async () => {
    await open("map")
    const kyla = someone(/Kyla/)
    const tray = () => document.querySelector<HTMLElement>("[data-tray]")
    pointer("pointerdown", kyla, { x: 10, y: 300 }, "touch")
    pointer("pointermove", window, { x: 10, y: 240 }, "touch")
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(tray()).toBeNull()
    pointer("pointerup", window, { x: 10, y: 240 }, "touch")

    pointer("pointerdown", kyla, { x: 10, y: 300 }, "touch")
    await once(() => expect(tray()).toBeInTheDocument())
    expect(within(tray()!).getAllByRole("listitem").map((one) => one.textContent)).toEqual(["PMYou", "Nobody"])
    // It came up right under the finger. That isn't choosing.
    under = tray()!.querySelector("li")
    pointer("pointermove", window, { x: 12, y: 302 }, "touch")
    pointer("pointerup", window, { x: 12, y: 302 }, "touch")
    expect(await screen.findByRole("dialog")).toHaveTextContent("Kyla Evangelista")
    expect(server.saved).toEqual([])
    await tap("Close", dialog())

    pointer("pointerdown", kyla, { x: 10, y: 300 }, "touch")
    await once(() => expect(tray()).toBeInTheDocument())
    under = [...tray()!.querySelectorAll("li")].at(-1)!
    pointer("pointermove", window, { x: 80, y: 500 }, "touch")
    pointer("pointerup", window, { x: 80, y: 500 }, "touch")
    await once(() => expect(toasts).toMatchObject([{ message: "Kyla has no discipler for now", action: { label: "Undo" } }]))
    expect(server.saved.map(said)).toEqual([["DELETE", "disciples", { disciplerId: "hannah", discipleId: "kyla", kind: "disciple" }]])
  })

  it("doesn't need any dragging: Enter opens them, and Move has everyone to choose from", async () => {
    await open("map")
    someone(/Kyla/).focus()
    await userEvent.keyboard("{Enter}")
    expect(dialog()).toHaveTextContent(/Hannah disciples them/)
    await tap("Move", dialog())
    await userEvent.type(await screen.findByRole("searchbox"), "pao")
    await userEvent.click(await within(dialog()).findByRole("button", { name: /Paolo/ }))
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Move Kyla to you\?/)
  })
})

describe("we talked", () => {
  const card = (name: RegExp) => screen.getByRole("heading", { name }).closest("article")!
  const names = () => within(screen.getByRole("region", { name: "Your disciples" })).getAllByRole("heading", { level: 3 }).map((one) => one.textContent)

  it("is one tap on their card, shows at once, and can be taken back", async () => {
    await open("mine")
    // Whoever has waited longest is first.
    expect(names()).toEqual(["Zeke Ezekiel Tan", "Josh Joshua Magno"])
    expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26, Hannah messaged/)
    await tap("We talked: Zeke")
    expect(card(/Zeke/)).toHaveTextContent(/Talked: today, with you/)
    await once(() => expect(toasts).toMatchObject([{ message: "You talked with Zeke today", action: { label: "Undo" }, other: { label: "Not today" } }]))
    expect(server.saved.map(said)).toEqual([["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "talked" }]])
    // He stays where he is, so the next tap isn't on somebody else.
    expect(names()).toEqual(["Zeke Ezekiel Tan", "Josh Joshua Magno"])
    toasts[0].action!.onClick()
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26, Hannah messaged/))
    expect(server.saved[1]).toMatchObject({ method: "DELETE", body: { id: server.saved[0].body!.id } })
  })

  it("can be another day after all", async () => {
    await open("mine")
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(1))
    act(() => toasts[0].other!.onClick())
    expect(await screen.findByRole("dialog")).toHaveTextContent(/When did you talk with Zeke\?/)
    await tap("Another day", dialog())
    const day = within(dialog()).getByLabelText("Which day?")
    fireEvent.change(day, { target: { value: "2026-12-30" } })
    expect(within(dialog()).getByRole("button", { name: "Save" })).toBeDisabled()
    fireEvent.change(day, { target: { value: "2026-12-20" } })
    await tap("Save", dialog())
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: Dec 20, with you/))
    expect(server.saved.map(said)).toEqual([
      ["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "talked" }],
      ["DELETE", "talks"],
      ["POST", "talks", { personId: "ezekiel", day: "2026-12-20", how: "talked" }],
    ].map(([method, url, body]) => (body ? [method, url, body] : [method, url, {}])))
  })

  it("goes back when it couldn't be saved", async () => {
    await open("mine")
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Zeke" }]))
    expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26/)
  })

  it("is noted by itself when they message them, and says that it went to a parent", async () => {
    await open("mine")
    server.instead = ({ url }) =>
      url.includes("/follow-ups/contact") ? { json: { who: "guardian", name: "Mrs. Tan", number: "09185550001", message: "Hello po", missingGuardian: false } } : null
    await tap("Message Zeke")
    fireEvent.click(await within(dialog()).findByRole("link", { name: "Open in Messages" }))
    await once(() => expect(toasts).toMatchObject([{ message: "You messaged Zeke's parent today" }]))
    expect(server.saved.map(said)).toEqual([["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "messaged" }]])
  })

  it("shows twelve weeks, and reads them out only where something happened", async () => {
    const weeks = Array.from({ length: 12 }, (_, i) => (i === 11 ? 3 : i === 7 ? 1 : 0))
    await open("mine", { ...WITH_TALKS, people: WITH_TALKS.people.map((person) => (person.memberId === "joshua" ? { ...person, weeks } : person)) })
    const josh = card(/Josh/)
    expect(josh).toHaveTextContent(/Talked: Dec 23, you called\s*In the weeks from Nov 22, Dec 20/)
    expect(josh).toHaveTextContent(/Bible study: Dec 19, Concepcion Lifeline\s*In the weeks from Dec 20/)
    expect(josh).toHaveTextContent(/Came: no record yet\s*Not in the last 12 weeks/)
  })
})
