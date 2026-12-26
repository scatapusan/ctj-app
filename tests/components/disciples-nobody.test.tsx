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

import { Disciples } from "@/components/admin/disciples/disciples"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"
import { asLeader, aServer, DATA, dialog, once, said, server, tap } from "../helpers/disciples-page"
import { aLifeline, aPerson, everything } from "../helpers/disciples"

/** Saying No to a name somebody typed: there was only Yes, or somebody else. */
beforeEach(() => {
  toasts.length = 0
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T17:00:00+08:00") })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const wrote = (words: Partial<DisciplePerson["wrote"]>) => ({ wrote: { discipler: null, disciples: null, prospects: null, lifelineLeader: null, ...words } })
async function open(view: string, data: DisciplesResponse = DATA) {
  window.history.replaceState(null, "", `/admin/disciples?view=${view}`)
  aServer({ "/api/admin/disciples": data })
  asLeader(<Disciples origin="https://ctj.test" />)
  await once(() => expect(screen.queryByText("Loading who walks with whom")).not.toBeInTheDocument())
}
const row = (text: string | RegExp) => screen.getByText(text).closest("li")!
const names = (there: boolean, ...typed: [memberId: string, box: string, name: string][]) =>
  ["PATCH", "disciples/names", { names: typed.map(([memberId, box, name]) => ({ memberId, box, name })), there }]

describe("not me", () => {
  it("is an answer on this leader's own page, and Undo asks again", async () => {
    await open("mine")
    await tap("Not me: Eli")
    expect(row('Wrote "kuya pao"')).toHaveTextContent("Name removed")
    expect(within(row('Wrote "kuya pao"')).queryByRole("button", { name: /^Yes/ })).not.toBeInTheDocument()
    // Nobody disciples him, so nothing says that somebody does.
    expect(screen.queryByRole("button", { name: "We met: Eli" })).not.toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([names(false, ["elijah", "discipler", "kuya pao"])]))
    // The cursor goes to Undo, and from there back to where the question begins.
    expect(screen.getByRole("button", { name: "Undo: Eli" })).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    expect(within(row('Wrote "kuya pao"')).getByRole("button", { name: "Yes, connect Eli" })).toHaveFocus()
    await once(() => expect(server.saved.map(said).at(-1)).toEqual(names(true, ["elijah", "discipler", "kuya pao"])))
    // The row says it all. A message on top of the next name would be in the way.
    expect(toasts).toEqual([])
  })

  it("goes back when it couldn't be saved", async () => {
    await open("mine")
    server.instead = () => "no signal"
    await tap("Not me: Eli")
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Eli" }]))
    expect(within(row('Wrote "kuya pao"')).getByRole("button", { name: "Not me: Eli" })).toBeInTheDocument()
  })

  it("and an Undo right after it get to the server in that order", async () => {
    await open("mine")
    let arrive = () => {}
    server.instead = async ({ body }) => {
      if (body?.there === false) await new Promise<void>((resolve) => (arrive = resolve))
      return null
    }
    await tap("Not me: Eli")
    await tap("Undo: Eli")
    expect(within(row('Wrote "kuya pao"')).getByRole("button", { name: "Not me: Eli" })).toBeInTheDocument()
    expect(server.saved).toHaveLength(1)
    arrive()
    await once(() => expect(server.saved.map(({ body }) => body!.there)).toEqual([false, true]))
  })
})

describe("in the list for everyone", () => {
  const paolo = DATA.people.find((one) => one.memberId === "paolo")!
  const [magno, reyes] = [aPerson("Joshua", "Magno", { nickname: "Josh" }), aPerson("Josh", "Reyes")]

  it("a name that fits two people can be neither", async () => {
    await open("names", everything({ people: [aPerson("Mateo", "Cruz", wrote({ discipler: "kuya josh" })), magno, reyes, paolo] }))
    await tap("Nobody: Mateo")
    expect(row(/wrote "kuya josh"/)).toHaveTextContent("Name removed")
    expect(screen.getByText("All done.")).toBeInTheDocument()
    await tap("Undo")
    expect(within(row(/wrote "kuya josh"/)).getAllByRole("button")[0]).toHaveFocus()
    expect(within(row(/wrote "kuya josh"/)).getByRole("button", { name: /Josh Reyes/ })).toBeInTheDocument()
  })

  it("a name that fits nobody goes too, and can come back", async () => {
    await open("names", everything({ people: [aPerson("Rica", "Baluyot", wrote({ discipler: "mama ko" })), paolo] }))
    // Whoever does know her is still a tap away from her page.
    expect(within(row(/wrote "mama ko"/)).getByRole("link")).toHaveAttribute("href", "/admin/members/rica?from=names")
    await tap("Nobody: Rica")
    expect(row(/wrote "mama ko"/)).toHaveTextContent("Name removed")
    await once(() => expect(server.saved.map(said)).toEqual([names(false, ["rica", "discipler", "mama ko"])]))
    await tap("Undo: Rica")
    expect(row(/wrote "mama ko"/)).toHaveTextContent("Nobody on file fits")
    expect(screen.getByRole("button", { name: "Nobody: Rica" })).toHaveFocus()
  })

  it("one name goes off a list, and the others go on asking", async () => {
    const [carl, raf] = [aPerson("Carl", "Dimaculangan"), aPerson("Rafael", "Buenaventura", { nickname: "Raf" })]
    await open("names", everything({ people: [aPerson("Miguel", "Ocampo", { nickname: "Migs", ...wrote({ disciples: "Carl D.\nRaf" }) }), carl, raf, paolo] }))
    await tap("Not anymore: Raf")
    expect(row('Migs wrote "Raf"')).toHaveTextContent("Name removed")
    expect(within(row('Migs wrote "Carl D."')).getByRole("button", { name: "Yes, connect Carl" })).toBeInTheDocument()
    expect(screen.getByText("1 name to connect. Say yes to what you know is right.")).toBeInTheDocument()
  })

  it("somebody else answers a name on a list for good, and Undo takes back both", async () => {
    const [raf, noel] = [aPerson("Rafael", "Buenaventura", { nickname: "Raf" }), aPerson("Noel", "Batungbakal")]
    await open("names", everything({ people: [aPerson("Miguel", "Ocampo", { nickname: "Migs", ...wrote({ disciples: "Raf" }) }), raf, noel, paolo] }))
    await tap("Someone else, not Raf: Raf")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Noel/ }))
    // At once. It used to go on asking about Raf, as if nothing had happened.
    expect(row('Migs wrote "Raf"')).toHaveTextContent(/Noel Batungbakal.*Connected/)
    await once(() => expect(server.saved.map(said)).toEqual([
      ["POST", "disciples", { disciplerId: "miguel", discipleId: "noel", kind: "disciple" }],
      names(false, ["miguel", "disciples", "Raf"]),
    ]))
    expect(screen.getByText("All done.")).toBeInTheDocument()
    await tap("Undo: Noel")
    expect(within(row('Migs wrote "Raf"')).getByRole("button", { name: "Yes, connect Raf" })).toBeInTheDocument()
    await once(() => expect(server.saved.slice(2).map(said)).toEqual([
      ["DELETE", "disciples", { disciplerId: "miguel", discipleId: "noel", kind: "disciple" }],
      names(true, ["miguel", "disciples", "Raf"]),
    ]))
  })

  it("somebody who couldn't be saved leaves the name where it was", async () => {
    const [raf, noel] = [aPerson("Rafael", "Buenaventura", { nickname: "Raf" }), aPerson("Noel", "Batungbakal")]
    await open("names", everything({ people: [aPerson("Miguel", "Ocampo", { nickname: "Migs", ...wrote({ disciples: "Raf" }) }), raf, noel, paolo] }))
    server.instead = () => "no signal"
    await tap("Someone else, not Raf: Raf")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Noel/ }))
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved for Noel" }]))
    expect(within(row('Migs wrote "Raf"')).getByRole("button", { name: "Yes, connect Raf" })).toBeInTheDocument()
    expect(server.saved).toHaveLength(1)
  })

  it("a Lifeline that isn't there anymore goes with everyone who wrote about it", async () => {
    const people = [aPerson("Eli", "Cruz", wrote({ lifelineLeader: "Kuya Pao" })), aPerson("Marco", "Cruz", wrote({ lifelineLeader: "paolo m." })), { ...paolo, ...wrote({ lifelineLeader: "Paolo Marasigan" }) }]
    await open("names", everything({ people, lifelines: [aLifeline("old", [["paolo", "leader"]], { active: false })] }))
    const card = () => row(/wrote you as their Lifeline leader/)
    await tap("Not anymore: Pao")
    expect(card()).toHaveTextContent("Names removed")
    // Paolo's own too, or he'd be asked about it next.
    await once(() => expect(server.saved.map(said)).toEqual([
      names(false, ["eli", "lifelineLeader", "Kuya Pao"], ["marco", "lifelineLeader", "paolo m."], ["paolo", "lifelineLeader", "Paolo Marasigan"]),
    ]))
    await tap("Undo")
    expect(within(card()).getByRole("button", { name: "Start your Lifeline" })).toBeInTheDocument()
  })

  it("a Lifeline says how it was answered last, after a change of mind", async () => {
    await open("mine")
    const card = () => row(/wrote you as their Lifeline leader/)
    await tap("Add them to Concepcion Lifeline")
    expect(card()).toHaveTextContent("In Concepcion Lifeline")
    await userEvent.click(within(card()).getByRole("button", { name: "Undo" }))
    await tap("Not anymore: Pao")
    expect(card()).toHaveTextContent("Name removed")
    expect(card()).not.toHaveTextContent("In Concepcion Lifeline")
  })
})
