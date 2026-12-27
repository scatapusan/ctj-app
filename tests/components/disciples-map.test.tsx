// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

type Said = { kind: string; message: string; id?: string; description?: string; action?: { label: string; onClick: () => void }; other?: { label: string; onClick: () => void } }
const toasts = vi.hoisted(() => [] as Said[])
const dismissed = vi.hoisted(() => [] as string[])
vi.mock("@/lib/toast", () => {
  const note = (kind: string) => (message: string, options?: Omit<Said, "kind" | "message">) => void toasts.push({ kind, message, ...options })
  return { toast: { success: note("success"), error: note("error"), info: note("info"), warning: note("warning"), dismiss: (id: string) => void dismissed.push(id) } }
})
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))

import { useState } from "react"
import { Disciples } from "@/components/admin/disciples/disciples"
import { Home } from "@/components/admin/home/home"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { aPerson } from "../helpers/disciples"
import { asLeader, aServer, DATA, dialog, once, said, server, tap } from "../helpers/disciples-page"

/** Josh was talked with this week, Zeke a month ago, and Kyla not yet. */
const lately: Record<string, Partial<DisciplePerson>> = {
  joshua: { talked: { day: "2026-12-23", how: "called", by: "paolo" }, study: { day: "2026-12-19", at: "Concepcion Lifeline" } },
  ezekiel: { talked: { day: "2026-11-26", how: "messaged", by: "hannah" }, study: { day: "2026-10-31", at: "Barkada Night" } },
}
const WITH_TALKS: DisciplesResponse = { ...DATA, people: DATA.people.map((person) => ({ ...person, ...lately[person.memberId] })) }

/** What's under the finger or the mouse. In here nothing has a place. */
let under: Element | null

/** A few minutes later each time: what was noted in the test before is remembered, as in an app that stays open. */
let minutes = 0
beforeEach(() => {
  toasts.length = 0
  under = null
  document.elementFromPoint = () => under
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(Date.parse("2026-12-26T17:00:00+08:00") + 5 * 60_000 * minutes++) })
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
const pointer = (type: string, on: Element | Window, at: { x: number; y: number }, how: "mouse" | "touch", buttons = type === "pointerup" ? 0 : 1) =>
  // jsdom has no PointerEvent of its own with these on it.
  fireEvent(on, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, clientX: at.x, clientY: at.y }), { pointerId: 1, isPrimary: true, pointerType: how }))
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

/** Hold with a finger until everyone who can take them comes up, and let go over one of those. */
async function carry(from: Element, onto: string) {
  pointer("pointerdown", from, { x: 10, y: 300 }, "touch")
  await once(() => expect(document.querySelector("[data-tray]")).toBeInTheDocument())
  under = document.querySelector(`[data-tray] [data-give-to="${onto}"]`)
  expect(under).not.toBeNull()
  pointer("pointermove", window, { x: 80, y: 500 }, "touch")
  pointer("pointerup", window, { x: 80, y: 500 }, "touch")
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
    // Zeke and Kyla, and the five without a discipler: Chloe, Eli, Tim, Nate and Hannah.
    expect(screen.getByText("7 people have no talk on record in the last two weeks. Look for the yellow rings.")).toBeInTheDocument()
    const ring = (name: RegExp) => someone(name).querySelector('[class*="ring-offset-primary"]') !== null
    expect([ring(/Josh/), ring(/Zeke/), ring(/Kyla/)]).toEqual([false, true, true])
    await tap("No Bible study lately")
    expect([ring(/Josh/), ring(/Zeke/), ring(/Kyla/)]).toEqual([false, true, true])
    // The words under a face are about the same thing, for whoever can't see a ring.
    expect(someone(/Zeke/)).toHaveTextContent(/last Bible study: 8 weeks/)
    expect(someone(/Kyla/)).toHaveTextContent(/last Bible study: No record/)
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

  it("asks before somebody else's disciple has nobody, and not about my own", async () => {
    await open("map")
    await carry(someone(/Kyla/), "nobody")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Nobody for Kyla\?.*Hannah Pascual disciples Kyla now\. Talk with Hannah first/)
    await tap("Leave it as it is")
    expect(web(/^Hannah/)).toHaveAccessibleName("Hannah: 1 disciple")
    await carry(someone(/Zeke/, web(/^You/)), "nobody")
    await once(() => expect(web(/^You/)).toHaveAccessibleName("You: 1 disciple"))
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([["DELETE", "disciples", { disciplerId: "paolo", discipleId: "ezekiel", kind: "disciple" }]]))
  })

  it("says which Josh, wherever there are two", async () => {
    await open("map", { ...DATA, people: [...DATA.people, aPerson("Josh", "Reyes", { core: true })] })
    await drag(someone(/Tim/, web(/No discipler yet/)), "josh")
    await once(() => expect(toasts.at(-1)).toMatchObject({ message: "Josh Reyes disciples Tim now" }))
    // With a finger, it says the whole name of whoever is under it before they let go.
    pointer("pointerdown", someone(/Kyla/), { x: 10, y: 300 }, "touch")
    await once(() => expect(document.querySelector("[data-tray]")).toBeInTheDocument())
    expect(screen.getByText("Drop Kyla on someone")).toBeInTheDocument()
    under = document.querySelector('[data-tray] [data-give-to="josh"]')
    pointer("pointermove", window, { x: 80, y: 500 }, "touch")
    await once(() => expect(screen.getByText("Drop Kyla on Josh Reyes")).toBeInTheDocument())
    // And on the card they're holding, which may be right over those words.
    expect(screen.getByText("to Josh Reyes")).toBeInTheDocument()
    fireEvent.keyDown(window, { key: "Escape" })
  })

  it("knows that an admin leads too, also one who isn't in the core", async () => {
    await open("map", { ...DATA, people: [...DATA.people, aPerson("Adminda", "Cruz", { leader: true })] })
    expect(within(web(/No discipler yet/)).queryByRole("button", { name: /Adminda/ })).not.toBeInTheDocument()
    expect(within(web(/Leaders with nobody yet/)).getByRole("button", { name: /Adminda/ })).toBeInTheDocument()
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

  it("lets go when the phone never says that the finger has left, and doesn't pick up whoever a rolling page stops on", async () => {
    await open("map")
    const tray = () => document.querySelector<HTMLElement>("[data-tray]")
    const hold = () => pointer("pointerdown", someone(/Kyla/), { x: 10, y: 300 }, "touch")
    for (const ends of [() => fireEvent(window, new Event("blur")), () => fireEvent(document, new Event("visibilitychange"))]) {
      hold()
      await once(() => expect(tray()).toBeInTheDocument())
      ends()
      await once(() => expect(tray()).toBeNull())
    }
    fireEvent.scroll(window)
    hold()
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(tray()).toBeNull()
    pointer("pointerup", window, { x: 10, y: 300 }, "touch")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("lets go when the mouse button was let go somewhere the page couldn't see", async () => {
    await open("map")
    pointer("pointerdown", someone(/Kyla/), { x: 10, y: 10 }, "mouse")
    pointer("pointermove", window, { x: 60, y: 60 }, "mouse")
    await once(() => expect(place("paolo")).toBeInTheDocument())
    under = place("paolo")
    pointer("pointermove", window, { x: 200, y: 200 }, "mouse", 0)
    await once(() => expect(place("paolo")).toBeNull())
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
    // She's Hannah's, so it asks.
    await tap("Nobody for now", await screen.findByRole("alertdialog"))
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
  /** What the server has by the time the page asks again. */
  const zekeOnFile = (talked: DisciplePerson["talked"]) => {
    const people = WITH_TALKS.people.map((person) => (person.memberId === "ezekiel" ? { ...person, talked } : person))
    server.instead = ({ method, url }) => (method === "GET" && url === "/api/admin/disciples" ? { json: { ...WITH_TALKS, people } } : null)
  }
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
    expect(server.saved.map(said)).toEqual([["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "talked", now: true }]])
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
    await tap("Save", dialog())
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("That day hasn't come yet.")
    fireEvent.change(day, { target: { value: "2026-12-20" } })
    zekeOnFile({ day: "2026-12-20", how: "talked", by: "paolo" })
    await tap("Save", dialog())
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: Dec 20, with you/))
    expect(server.saved.map(said)).toEqual([
      ["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "talked", now: true }],
      // The right one is there before the wrong one goes.
      ["POST", "talks", { personId: "ezekiel", day: "2026-12-20", how: "talked", now: false }],
      ["DELETE", "talks"],
    ].map(([method, url, body]) => (body ? [method, url, body] : [method, url, {}])))
  })

  it("stays today's when they close the question, or the right day can't be saved", async () => {
    await open("mine")
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(1))
    act(() => toasts[0].other!.onClick())
    await screen.findByRole("dialog")
    await tap("Close", dialog())
    // It still says so, and can still be taken back.
    await once(() => expect(toasts).toHaveLength(2))
    expect(toasts[1]).toMatchObject({ message: "You talked with Zeke today", action: { label: "Undo" }, other: { label: "Not today" } })
    expect(card(/Zeke/)).toHaveTextContent(/Talked: today, with you/)

    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    act(() => toasts[1].other!.onClick())
    await screen.findByRole("dialog")
    await tap("Yesterday", dialog())
    // One message, in place of the one that says today. Trying again does the rest as well: today's goes.
    await once(() => expect(toasts.at(-1)).toMatchObject({ id: server.saved[0].body!.id, message: "Not saved for Zeke", description: expect.stringMatching(/It still says today\.$/), action: { label: "Try again" } }))
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: today, with you/))
    expect(server.saved.map(({ method }) => method)).toEqual(["POST", "POST"])
    zekeOnFile({ day: "2026-12-25", how: "talked", by: "paolo" })
    act(() => toasts.at(-1)!.action!.onClick())
    await once(() => expect(server.saved.slice(2).map(({ method, body }) => [method, body!.day ?? body!.id])).toEqual([["POST", "2026-12-25"], ["DELETE", server.saved[0].body!.id]]))
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: yesterday, with you/))
    expect(server.saved[2].body!.id).toBe(server.saved[1].body!.id)
  })

  it("goes back when it couldn't be saved, and trying again is the same talk", async () => {
    await open("mine")
    // It arrived, and only the answer got lost.
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Zeke", action: { label: "Try again" } }]))
    expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26/)
    server.instead = () => null
    await tap("We talked: Zeke")
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "success", message: "You talked with Zeke today" }))
    act(() => toasts.at(-1)!.action!.onClick())
    await once(() => expect(server.saved).toHaveLength(3))
    expect(new Set(server.saved.map((one) => one.body!.id)).size).toBe(1)
  })

  it("is only the day they said last, when an earlier one may have got through without an answer", async () => {
    await open("map")
    const say = async (day: string) => {
      await userEvent.click(someone(/Zeke/, web(/^You/)))
      await tap(day, dialog())
    }
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await say("Today")
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Zeke" }]))
    const lost = server.saved[0].body!.id
    // The right day gets through. Then taking the other one away doesn't, and says so.
    dismissed.length = 0
    server.instead = ({ method }) => (method === "DELETE" ? "no signal" : null)
    await say("Yesterday")
    await once(() => expect(toasts.map(({ message }) => message)).toEqual(["Not saved for Zeke", "You talked with Zeke yesterday", "It may say today for Zeke as well"]))
    expect(dismissed).toEqual([lost])
    expect(server.saved.slice(1).map(({ method, body }) => [method, body!.day ?? body!.id])).toEqual([["POST", "2026-12-25"], ["DELETE", lost]])
    server.instead = () => null
    act(() => toasts[2].action!.onClick())
    await once(() => expect(server.saved.at(-1)).toMatchObject({ method: "DELETE", body: { id: lost } }))
    expect(server.saved).toHaveLength(4)
    expect(toasts).toHaveLength(3)
  })

  it("is one talk when it's tapped twice, or once more while its message is up", async () => {
    await open("mine")
    const button = screen.getByRole("button", { name: "We talked: Zeke" })
    fireEvent.click(button)
    fireEvent.click(button)
    await once(() => expect(toasts).toHaveLength(1))
    vi.setSystemTime(Date.now() + 5_000)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(2))
    expect(server.saved).toHaveLength(1)
    // The same message again, and one Undo is enough.
    expect(toasts[1]).toMatchObject({ id: toasts[0].id, message: "You talked with Zeke today", other: { label: "Not today" } })
    act(() => toasts[1].action!.onClick())
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26, Hannah messaged/))
  })

  it("is on file when it's noted again while the Undo is still on its way", async () => {
    await open("mine")
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(1))
    let through = () => {}
    server.instead = async ({ method }) => {
      if (method === "DELETE") await new Promise<void>((resolve) => (through = resolve))
      return null
    }
    act(() => toasts[0].action!.onClick())
    // They did talk after all.
    await tap("We talked: Zeke")
    expect(toasts).toHaveLength(1)
    expect(server.saved.map(({ method }) => method)).toEqual(["POST", "DELETE"])
    await act(async () => through())
    await once(() => expect(toasts).toHaveLength(2))
    expect(server.saved.map(({ method }) => method)).toEqual(["POST", "DELETE", "POST"])
    expect(server.saved[2].body!.id).not.toBe(server.saved[0].body!.id)
  })

  it("takes nothing away that was on file already, and can add yesterday's to it", async () => {
    await open("mine")
    server.instead = ({ method, body }) => (method === "POST" ? { json: { ok: true, id: body!.now ? "this-morning" : body!.id, day: body!.day } } : null)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toMatchObject([{ id: "this-morning", message: "You talked with Zeke today", description: "That was on file already.", action: { label: "Another day" } }]))
    // There's nothing to undo: this tap changed nothing.
    expect(toasts[0].other).toBeUndefined()
    expect(card(/Zeke/)).toHaveTextContent(/Talked: today, with you/)
    act(() => toasts[0].action!.onClick())
    await screen.findByRole("dialog")
    await tap("Yesterday", dialog())
    await once(() => expect(toasts.at(-1)).toMatchObject({ message: "You talked with Zeke yesterday", action: { label: "Undo" } }))
    expect(server.saved.map(({ method, body }) => [method, body!.day])).toEqual([["POST", "2026-12-26"], ["POST", "2026-12-25"]])
    // The later one is what counts.
    expect(card(/Zeke/)).toHaveTextContent(/Talked: today, with you/)
  })

  it("is a new one, with its own Undo, once the message has gone and it isn't on file anymore", async () => {
    await open("mine")
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(1))
    // Somebody removed it on Zeke's own page.
    vi.setSystemTime(Date.now() + 60_000)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toHaveLength(2))
    expect(server.saved[1].body!.id).not.toBe(server.saved[0].body!.id)
    expect(toasts[1]).toMatchObject({ action: { label: "Undo" } })
  })

  // Pages stay open over midnight, and some phones are a day off.
  it("is on the day it is at the church, whatever this phone thinks", async () => {
    await open("mine")
    server.instead = ({ method, body }) => (method === "POST" ? { json: { ok: true, id: body!.id, day: "2026-12-27" } } : null)
    await tap("We talked: Zeke")
    await once(() => expect(toasts).toMatchObject([{ message: "You talked with Zeke today" }]))
    expect(card(/Zeke/)).toHaveTextContent(/Talked: Dec 27, with you/)
    // And so is the day before it.
    act(() => toasts[0].other!.onClick())
    await screen.findByRole("dialog")
    server.instead = ({ method, body }) => (method === "POST" ? { json: { ok: true, id: body!.id, day: body!.day } } : null)
    await tap("Yesterday", dialog())
    await once(() => expect(toasts.at(-1)).toMatchObject({ message: "You talked with Zeke yesterday" }))
    expect(server.saved[1].body).toMatchObject({ day: "2026-12-26", now: false })
  })

  it("can be undone, or put on another day, from the page after this one", async () => {
    window.history.replaceState(null, "", "/admin")
    const home = {
      today: "2026-12-26", focus: null, next: null, last: null, year: [], followUps: { waiting: 0, people: [] }, birthdays: { until: "2027-01-25", untilEvent: null, people: [] },
      disciples: { waiting: 1, people: [{ ...WITH_TALKS.people.find((one) => one.memberId === "ezekiel")!, talked: null }] }, lifelinesToday: [], prayers: { waiting: 0, serious: false }, checks: [],
    }
    let goTo: (page: React.ReactNode) => void = () => {}
    function Console() {
      const [page, setPage] = useState<React.ReactNode>(<Home origin="https://ctj.test" />)
      goTo = (next) => act(() => setPage(next))
      return page
    }
    aServer({ "/api/admin/home": home, "/api/admin/disciples": WITH_TALKS })
    asLeader(<Console />)
    await userEvent.click(await screen.findByRole("button", { name: "We talked: Zeke" }))
    await once(() => expect(toasts).toHaveLength(1))
    goTo(<Disciples origin="https://ctj.test" />)
    await screen.findByRole("heading", { name: "Your disciples" })

    act(() => toasts[0].other!.onClick())
    expect(await screen.findByRole("dialog")).toHaveTextContent(/When did you talk with Zeke\?/)
    zekeOnFile({ day: "2026-12-25", how: "talked", by: "paolo" })
    await tap("Yesterday", dialog())
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: yesterday, with you/))
    await once(() => expect(server.saved.map(({ method }) => method)).toEqual(["POST", "POST", "DELETE"]))
    zekeOnFile(lately.ezekiel.talked!)
    act(() => toasts.at(-1)!.action!.onClick())
    await once(() => expect(card(/Zeke/)).toHaveTextContent(/Talked: Nov 26, Hannah messaged/))
  })

  const MRS_TAN = { json: { who: "guardian", name: "Mrs. Tan", number: "09185550001", message: "Hello po", missingGuardian: false } }

  it("is noted by itself when they message them, and says that it went to a parent", async () => {
    await open("mine")
    server.instead = ({ url }) => (url.includes("/follow-ups/contact") ? MRS_TAN : null)
    await tap("Message Zeke")
    fireEvent.click(await within(dialog()).findByRole("link", { name: "Open in Messages" }))
    await once(() => expect(toasts).toMatchObject([{ message: "You messaged Zeke's parent today" }]))
    expect(server.saved.map(said)).toEqual([["POST", "talks", { personId: "ezekiel", day: "2026-12-26", how: "messaged", now: true }]])
  })

  // The third database update isn't there yet, and the first two are.
  it("is kept with the follow-ups while the database can't remember talks", async () => {
    await open("mine")
    const NEEDS_UPDATE = { status: 409, json: { error: "This needs the database update first." } }
    server.instead = ({ url }) => (url.includes("/follow-ups/contact") ? MRS_TAN : url.endsWith("/talks") ? NEEDS_UPDATE : null)
    await tap("Message Zeke")
    fireEvent.click(await within(dialog()).findByRole("link", { name: "Open in Messages" }))
    await once(() => expect(server.saved).toHaveLength(2))
    expect(server.saved[1]).toMatchObject({ method: "POST", url: "/api/admin/follow-ups", body: { memberId: "ezekiel", action: "messaged" } })
    // The message is what they came for. Nobody needs to hear about the database.
    expect(toasts).toEqual([])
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
