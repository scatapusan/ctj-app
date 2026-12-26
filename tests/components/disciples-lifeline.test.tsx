// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, screen, within } from "@testing-library/react"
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

import { Disciples } from "@/components/admin/disciples/disciples"
import { LifelinePage } from "@/components/admin/disciples/lifeline-page"
import { asLeader, aServer, DATA, dialog, once, said, server, tap } from "../helpers/disciples-page"
import { aLifeline, aMeeting, everything } from "../helpers/disciples"
import { router } from "../helpers/navigation"

beforeEach(() => {
  toasts.length = 0
  router.push.mockClear()
  window.history.replaceState(null, "", "/admin/disciples")
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function open(data = DATA, id = "concepcion") {
  aServer({ "/api/admin/disciples": data })
  asLeader(<LifelinePage id={id} origin="https://ctj.test" />)
  return screen.findByRole("heading", { level: 1 })
}
const section = (name: string | RegExp) => screen.getByRole("heading", { name }).closest("section")!

describe("a Lifeline's page", () => {
  it("has when, where, who leads, what they read, and who was last there when", async () => {
    await open()
    expect(screen.getByText("Paolo's house")).toBeInTheDocument()
    expect(screen.getByText("Pao leads, Josh helps")).toBeInTheDocument()
    expect(within(section("What you're reading")).getByRole("link", { name: /This week's lesson.*The vine/ })).toHaveAttribute("href", "/study/the-vine")
    const people = within(section(/^Who's in it/)).getAllByRole("listitem").map((row) => row.textContent)
    expect(people[0]).toMatch(/Paolo.*Leader.*Last there Dec\s19/)
    expect(people[1]).toMatch(/Joshua.*Co-leader/)
    expect(people[3]).toMatch(/Ezekiel.*No record yet/)
    expect(section("When you met")).toHaveTextContent(/Sat, Dec 19.*The way.*John 14:1-9.*Josh, Nate and Pao/)
  })

  it("writes the message for the group chat from what's on file, for the next time they meet", async () => {
    await open()
    expect(screen.getByText(/^Lifeline tonight/)).toHaveTextContent("Lifeline tonight, 7 PM, at Paolo's house. We're reading John 15:1-11: https://ctj.test/study/the-vine")
    cleanup()
    // Tonight is over, so it's about next week.
    const [concepcion, parang] = DATA.lifelines
    await open({ ...DATA, lifelines: [{ ...concepcion, met: [aMeeting("tonight", "2026-12-26", ["paolo"], { lifelineId: "concepcion" })] }, parang] })
    expect(screen.getByText(/^Lifeline next Saturday/)).toBeInTheDocument()
  })

  it("sends only what was changed, and takes it back with Undo", async () => {
    await open()
    await tap("Change when and where")
    await userEvent.clear(screen.getByLabelText(/Place/))
    await userEvent.type(screen.getByLabelText(/Place/), "Church, 2nd floor")
    await tap("Save", dialog())
    expect(screen.getByText("Church, 2nd floor")).toBeInTheDocument()
    await once(() => expect(toasts).toHaveLength(1))
    toasts[0].action!.onClick()
    expect(await screen.findByText("Paolo's house")).toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([
      ["PATCH", "lifelines/concepcion", { place: "Church, 2nd floor" }],
      ["PATCH", "lifelines/concepcion", { place: "Paolo's house", join: [], leave: [] }],
    ]))
  })

  it("asks before throwing away what was typed", async () => {
    await open()
    await tap("Change when and where")
    await tap("Close", dialog())
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await tap("Change when and where")
    await userEvent.type(screen.getByLabelText("Name"), " A")
    await tap("Close", dialog())
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Leave without saving?")
    await tap("Keep editing")
    expect(screen.getByLabelText("Name")).toHaveValue("Concepcion Lifeline A")
  })

  it("lets someone help lead, takes them out, and puts them back as they were", async () => {
    await open()
    await tap(/Nathaniel/)
    await tap("Make Nate a co-leader", dialog())
    expect(screen.getByText("Pao leads, Josh and Nate help")).toBeInTheDocument()
    await tap(/Nathaniel/)
    await tap("Take Nate out", dialog())
    await once(() => expect(screen.getByRole("heading", { name: "Who's in it 3" })).toHaveFocus())
    await once(() => expect(toasts.at(-1)!.message).toBe("Nate is out of Concepcion Lifeline"))
    toasts.at(-1)!.action!.onClick()
    expect(await screen.findByText("Pao leads, Josh and Nate help")).toBeInTheDocument()
    await once(() => expect(server.saved.map(({ body }) => body)).toEqual([
      { join: [{ memberId: "nathaniel", role: "co_leader" }] },
      { leave: ["nathaniel"] },
      { join: [{ memberId: "nathaniel", role: "co_leader" }], leave: [] },
    ]))
  })

  it("adds several people without closing in between, one after the other", async () => {
    await open()
    let first = () => {}
    server.instead = ({ method }) => (method === "PATCH" && server.saved.length === 1 ? new Promise((resolve) => (first = () => resolve({}))) : null)
    await tap("Add people")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Chloe/ }))
    await userEvent.click(within(dialog()).getByRole("button", { name: /Timothy/ }))
    expect(dialog()).toHaveTextContent("Added: Chloe and Tim")
    // They keep their place in the list, ticked, so the next name is where it was.
    const rows = () => within(dialog()).getAllByRole("listitem").map((row) => row.querySelector("button")!.getAttribute("aria-pressed"))
    expect(rows()).toEqual(["true", "false", "true"])
    // On slow signal the second waits for the first, so they can't land the wrong way round.
    expect(server.saved).toHaveLength(1)
    first()
    await once(() => expect(server.saved.map(({ body }) => body)).toEqual([
      { join: [{ memberId: "chloe", role: "member" }] },
      { join: [{ memberId: "timothy", role: "member" }] },
    ]))
    // Tapped by mistake: once more takes them out.
    await userEvent.click(within(dialog()).getByRole("button", { name: /Timothy/ }))
    await once(() => expect(server.saved.at(-1)!.body).toEqual({ leave: ["timothy"] }))
    expect(rows()[2]).toBe("false")
    await tap("Done", dialog())
    expect(screen.getByRole("heading", { name: "Who's in it 5" })).toBeInTheDocument()
  })

  it("takes in someone who isn't on file yet, without them having been anywhere", async () => {
    await open()
    server.instead = ({ url }) => (url === "/api/admin/members" ? { json: { ok: true, memberId: "dodong" } } : null)
    await tap("Add people")
    await userEvent.type(within(dialog()).getByRole("searchbox"), "dodong salazar")
    await tap("Add someone new", dialog())
    await tap("Add them", dialog())
    await once(() => expect(dialog()).toHaveTextContent("Added: Dodong"))
    await tap("Done", dialog())
    expect(screen.getByRole("heading", { name: "Who's in it 5" })).toBeInTheDocument()
    // Going on file put them in the Lifeline already. Nothing is sent a second time.
    expect(server.saved.map(({ method, url }) => [method, url])).toEqual([["POST", "/api/admin/members"]])
  })

  it("puts someone back out when they couldn't be added", async () => {
    await open()
    server.instead = ({ method }) => (method === "PATCH" ? "no signal" : null)
    await tap("Add people")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Chloe/ }))
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Concepcion Lifeline wasn't changed" }]))
    expect(dialog()).not.toHaveTextContent("Added:")
  })

  it("reads its own lesson, or this week's like everyone", async () => {
    await open()
    await tap("Change what you're reading")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Coming home/ }))
    expect(section("What you're reading")).toHaveTextContent(/Chosen for this Lifeline.*Coming home/)
    await tap("Change what you're reading")
    await tap("This week's lesson, like everyone", dialog())
    expect(section("What you're reading")).toHaveTextContent(/This week's lesson.*The vine/)
    await once(() => expect(server.saved.map(({ body }) => body)).toEqual([{ studyId: "coming-home" }, { studyId: null }]))
  })

  it("closes only after asking, keeps what it did, and opens again", async () => {
    await open()
    await tap("Close this Lifeline")
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Close Concepcion Lifeline?")
    await tap("Close it")
    expect(screen.getByText("Closed")).toBeInTheDocument()
    expect(section("When you met")).toHaveTextContent("Dec 19")
    expect(screen.queryByRole("button", { name: "We met" })).not.toBeInTheDocument()
    await tap("Open it again")
    await once(() => expect(server.saved.map(({ body }) => body)).toEqual([{ active: false }, { active: true }]))
  })

  it("that isn't there any more isn't an empty page, and neither is one before the update", async () => {
    await open(DATA, "gone")
    expect(screen.getByText("This Lifeline is no longer on file")).toBeInTheDocument()
    cleanup()
    await open(everything({ enabled: false }))
    expect(screen.getByText(/Ask an admin to run it/)).toBeInTheDocument()
  })
})

describe("all the Lifelines", () => {
  async function all(data = DATA) {
    window.history.replaceState(null, "", "/admin/disciples?view=lifelines")
    aServer({ "/api/admin/disciples": data })
    asLeader(<Disciples origin="https://ctj.test" />)
    await screen.findByRole("heading", { name: /Lifelines$/ })
  }

  it("come in the order they meet next, with the closed ones apart", async () => {
    const more = [aLifeline("sunday", [], { day: 0 }), aLifeline("roaming", [], { day: null, startTime: null }), aLifeline("old", [["paolo", "leader"]], { active: false })]
    await all({ ...DATA, lifelines: [...more, ...DATA.lifelines] })
    const cards = screen.getAllByRole("article")
    expect(cards.map((card) => within(card).getByRole("heading").textContent)).toEqual(["Concepcion Lifeline", "Sunday Lifeline", "Parang Lifeline", "Roaming Lifeline", "Old Lifeline"])
    expect(cards[0]).toHaveTextContent(/Tonight, 7 PM.*Pao leads, Josh helps.*4 people, last met Dec\s19/)
    expect(cards[3]).toHaveTextContent(/No set day.*Nobody leads it yet/)
    expect(cards[4].closest("details")).not.toHaveAttribute("open")
  })

  it("start with a name and a leader, once however often it's sent", async () => {
    await all()
    await tap("Start a Lifeline")
    expect(screen.getByLabelText("Name")).toHaveValue("Pao's Lifeline")
    // The name goes along with the leader, until somebody types one.
    await tap("Change", dialog())
    await userEvent.click(within(dialog()).getByRole("button", { name: /Hannah/ }))
    expect(screen.getByLabelText("Name")).toHaveValue("Hannah's Lifeline")
    await userEvent.selectOptions(screen.getByLabelText("Day"), "Friday")
    fireEvent.change(screen.getByLabelText(/Time/), { target: { value: "19:30" } })
    server.instead = ({ method }) => (method === "POST" && server.saved.length === 1 ? "no signal" : null)
    await tap("Start it", dialog())
    expect(await within(dialog()).findByRole("alert")).toHaveTextContent("No signal")
    await tap("Start it", dialog())
    await once(() => expect(router.push).toHaveBeenCalledWith(`/admin/disciples/lifelines/${server.saved[0].body!.id}`))
    expect(server.saved[1].body).toEqual(server.saved[0].body)
    expect(server.saved[0].body).toMatchObject({ name: "Hannah's Lifeline", day: 5, startTime: "19:30", place: null, join: [{ memberId: "hannah", role: "leader" }] })
  })
})
