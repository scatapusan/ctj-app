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

import { Disciples } from "@/components/admin/disciples/disciples"
import type { DisciplesResponse } from "@/lib/api-types"
import { asLeader, aServer, DATA, dialog, once, PEOPLE, said, server, tap } from "../helpers/disciples-page"
import { aPerson, everything } from "../helpers/disciples"

beforeEach(() => {
  toasts.length = 0
  window.history.replaceState(null, "", "/admin/disciples")
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T17:00:00+08:00") })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

async function open(data: DisciplesResponse = DATA, leader?: Parameters<typeof asLeader>[1]) {
  aServer({ "/api/admin/disciples": data })
  asLeader(<Disciples origin="https://ctj.test" />, leader)
  await screen.findByRole("heading", { level: 1 })
  await once(() => expect(screen.queryByText("Loading who walks with whom")).not.toBeInTheDocument())
}
const card = (name: RegExp) => screen.getByRole("heading", { name }).closest("article")!

describe("my disciples", () => {
  it("say when we last met on our own, what we read and what's next", async () => {
    await open()
    const josh = card(/Joshua Magno/)
    expect(josh).toHaveTextContent(/Met Dec 16, Mark 4:35-41/)
    // The Lifeline is every week, and would hide that it's been a while for the two of them. It has a line of its own.
    expect(josh).toHaveTextContent(/Bible study: Dec 19, Concepcion Lifeline/)
    expect(josh).toHaveTextContent(/Next for you two.*Coming home.*Luke 15:11-24/)
    expect(josh).toHaveTextContent("Next seminar: REACH")
    expect(within(josh).getByRole("link", { name: /Joshua/ })).toHaveAttribute("href", "/admin/members/joshua?from=disciples")
    expect(card(/Ezekiel Tan/)).toHaveTextContent(/No one-on-one yet.*To begin with.*Who is this man/)
  })

  it("take two taps for We met, and it shows before the server has answered", async () => {
    await open()
    let answer = () => {}
    server.instead = ({ method, url }) => (method === "POST" && url.endsWith("meetups") ? new Promise((resolve) => (answer = () => resolve({}))) : null)
    await tap("We met: Zeke")
    await tap("Save", dialog())
    expect(card(/Ezekiel Tan/)).toHaveTextContent(/Met today, Mark 4:35-41.*Next for you two.*Coming home/)
    expect(toasts).toEqual([])
    answer()
    await once(() => expect(toasts).toMatchObject([{ kind: "success", message: "You and Zeke met today", description: "Mark 4:35-41" }]))
    expect(server.saved.map(said)).toEqual([["POST", "meetups", { day: "2026-12-26", lifelineId: null, people: ["ezekiel"], studyId: "who-is-this-man", passage: "Mark 4:35-41" }]])

    toasts[0].action!.onClick()
    await once(() => expect(card(/Ezekiel Tan/)).toHaveTextContent("No one-on-one yet"))
    expect(server.saved[1]).toMatchObject({ method: "DELETE", url: `/api/admin/meetups/${server.saved[0].body!.id}` })
  })

  it("go back when it couldn't be saved, and a second try is the same meeting", async () => {
    await open()
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await tap("We met: Zeke")
    await tap("Yesterday", dialog())
    await tap("Save", dialog())
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved: You and Zeke", action: { label: "Try again" } }]))
    expect(card(/Ezekiel Tan/)).toHaveTextContent("No one-on-one yet")
    // Opened again, it still has what was chosen, and says why it's there.
    await tap("We met: Zeke")
    expect(within(dialog()).getByRole("button", { name: "Yesterday" })).toHaveAttribute("aria-pressed", "true")
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("No signal")
    await tap("Close", dialog())

    server.instead = () => null
    toasts[0].action!.onClick()
    await once(() => expect(card(/Ezekiel Tan/)).toHaveTextContent("Met yesterday"))
    expect(server.saved[1].body).toEqual(server.saved[0].body)
  })

  it("aren't taken from someone else without asking, and a parent is mentioned once", async () => {
    await open()
    await tap("Add a disciple")
    await userEvent.type(screen.getByRole("searchbox"), "kyla")
    await userEvent.click(await within(dialog()).findByRole("button", { name: /Kyla.*Hannah disciples them/ }))
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Move Kyla to you\?.*Hannah Pascual disciples Kyla now\. Talk with Hannah first/)
    await tap("Leave it as it is")
    expect(server.saved).toEqual([])

    await tap("Add a disciple")
    await userEvent.type(screen.getByRole("searchbox"), "kyla")
    await userEvent.click(await within(dialog()).findByRole("button", { name: /Kyla/ }))
    await userEvent.click(await screen.findByRole("button", { name: "Move Kyla" }))
    await once(() => expect(toasts).toHaveLength(1))
    expect(toasts[0]).toMatchObject({ message: "Kyla is your disciple now", description: expect.stringMatching(/Make sure a parent knows, and meet where other people are around/) })
    expect(card(/Kyla Evangelista/)).toBeInTheDocument()
    // One request: the server takes them from Hannah in the same step.
    expect(server.saved.map(said)).toEqual([["POST", "disciples", { disciplerId: "paolo", discipleId: "kyla", kind: "disciple", insteadOf: "hannah" }]])
    toasts[0].action!.onClick()
    await once(() => expect(server.saved.at(-1)!.body).toEqual({ disciplerId: "hannah", discipleId: "kyla", kind: "disciple", insteadOf: "paolo" }))
  })
})

describe("who I hope to disciple", () => {
  const list = () => screen.getByRole("heading", { name: "Hoping to disciple" }).closest("section")!

  it("becomes a disciple with Start, and goes off the list with Undo", async () => {
    await open()
    await tap(/^Remove Tim/)
    await once(() => expect(toasts).toHaveLength(1))
    expect(within(list()).queryByText(/Garcia-Uy/)).not.toBeInTheDocument()
    // The button went with the tap. A screen reader isn't left at the top of the page.
    expect(screen.getByRole("heading", { name: "Hoping to disciple" })).toHaveFocus()
    toasts[0].action!.onClick()
    await userEvent.click(await within(list()).findByRole("button", { name: /^Start: Tim/ }))
    expect(card(/Timothy Garcia-Uy/)).toBeInTheDocument()
    expect(within(list()).queryByText(/Garcia-Uy/)).not.toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([
      ["DELETE", "disciples", { disciplerId: "paolo", discipleId: "timothy", kind: "prospect" }],
      ["POST", "disciples", { disciplerId: "paolo", discipleId: "timothy", kind: "prospect" }],
      ["POST", "disciples", { disciplerId: "paolo", discipleId: "timothy", kind: "disciple" }],
    ]))
  })
})

describe("names people wrote", () => {
  it("about me are a yes on my own page, which stays where it was and can be undone", async () => {
    await open()
    const panel = () => screen.getByRole("heading", { name: "Do you disciple them?" }).closest("section")!
    expect(panel()).toHaveTextContent('Wrote "kuya pao"')
    expect(panel()).toHaveTextContent(/Some are under 18, or have no birthday on file/)
    const yes = screen.getByRole("button", { name: "Yes, connect Eli" })
    await userEvent.click(yes)
    expect(panel()).toHaveTextContent("Connected")
    // Undo comes up in its place. If it were the same button, tapping twice to be sure would undo it.
    expect(yes).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Undo: Eli" })).toHaveFocus()
    expect(card(/Elijah Quiambao/)).toBeInTheDocument()
    await tap("Undo: Eli")
    await once(() => expect(server.saved.map(({ method }) => method)).toEqual(["POST", "DELETE"]))
    expect(screen.queryByRole("button", { name: "We met: Eli" })).not.toBeInTheDocument()
    expect(within(panel()).getByRole("button", { name: "Yes, connect Eli" })).toBeInTheDocument()
  })

  it("come first for someone just starting, and wait below for someone who has disciples", async () => {
    const order = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)
    await open()
    expect(order().slice(-3)).toEqual(["Your disciples", "Do you disciple them?", "Hoping to disciple"])
    cleanup()
    await open({ ...DATA, links: [] })
    expect(order().slice(-3)).toEqual(["Do you disciple them?", "Who will you walk with?", "Hoping to disciple"])
    // It stays there, with the next name still under the thumb.
    await tap("Yes, connect Eli")
    expect(order().slice(-3)).toEqual(["Do you disciple them?", "Your disciples", "Hoping to disciple"])
  })

  it("don't tell a leader that someone hopes to disciple them", async () => {
    window.history.replaceState(null, "", "/admin/disciples?view=names")
    const andrea = aPerson("Andrea", "Villanueva", { wrote: { discipler: null, disciples: null, prospects: "Kuya Pao, Chloe", lifelineLeader: null } })
    const data = everything({ people: [andrea, ...PEOPLE.map((one) => ({ ...one, wrote: { discipler: null, disciples: null, prospects: null, lifelineLeader: null } }))] })
    await open(data)
    expect(screen.getByText("1 name to connect. Say yes to what you know is right.")).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent("Kuya Pao")
    cleanup()
    await open({ ...data }, { memberId: "andrea" })
    expect(document.body).toHaveTextContent('You wrote "Kuya Pao"')
  })

  it("that fit two people are a choice between them", async () => {
    window.history.replaceState(null, "", "/admin/disciples?view=names")
    const reyes = aPerson("Josh", "Reyes", { memberId: "reyes" })
    const mateo = aPerson("Mateo", "Cruz", { wrote: { discipler: "kuya josh", disciples: null, prospects: null, lifelineLeader: null } })
    await open(everything({ people: [mateo, reyes, ...PEOPLE.filter((one) => ["joshua", "hannah"].includes(one.memberId))] }), { memberId: "hannah" })
    const question = () => screen.getByText(/wrote "kuya josh" as their discipler/).closest("li")!
    await userEvent.click(within(question()).getByRole("button", { name: /Josh Reyes/ }))
    expect(question()).toHaveTextContent("Josh disciples Mateo")
    // Where the question was, and where the cursor was.
    expect(within(question()).getByRole("button", { name: "Undo" })).toHaveFocus()
    await once(() => expect(server.saved.map(said)).toEqual([["POST", "disciples", { disciplerId: "reyes", discipleId: "mateo", kind: "disciple" }]]))
  })

  it("start this leader's own Lifeline, with the people who wrote about it", async () => {
    await open({ ...DATA, lifelines: [] })
    expect(screen.getByText(/wrote you as their Lifeline leader/)).toHaveTextContent("Eli wrote you as their Lifeline leader.")
    await tap("Start your Lifeline")
    expect(dialog()).toHaveTextContent("Eli will be in it.")
    await tap("Start it", dialog())
    await once(() => expect(server.saved[0].body).toMatchObject({ name: "Pao's Lifeline", join: [{ memberId: "paolo", role: "leader" }, { memberId: "elijah", role: "member" }] }))
  })

  it("are all in one list for whoever looks after everyone, with who would lead a Lifeline", async () => {
    window.history.replaceState(null, "", "/admin/disciples?view=names")
    const mateo = aPerson("Mateo", "Cruz", { wrote: { discipler: "Kuya Nonoy", disciples: null, prospects: null, lifelineLeader: null } })
    await open({ ...DATA, people: [mateo, ...PEOPLE] }, { memberId: "hannah" })
    expect(screen.getByText("2 names to connect. Say yes to what you know is right.")).toBeInTheDocument()
    await tap("Add them to Concepcion Lifeline")
    expect(screen.getByText("In Concepcion Lifeline")).toBeInTheDocument()
    await tap(/^Someone else, not Pao: Eli/)
    await userEvent.click(within(dialog()).getByRole("button", { name: /Hannah.*You/ }))
    expect(screen.getByText("You disciple them")).toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([
      ["PATCH", "lifelines/concepcion", { join: [{ memberId: "elijah", role: "member" }] }],
      ["POST", "disciples", { disciplerId: "hannah", discipleId: "elijah", kind: "disciple" }],
    ]))
    expect(screen.getByText("All done.")).toBeInTheDocument()
    // Nobody on file fits, so there is nothing to say yes to. It's listed apart.
    expect(screen.getByRole("link", { name: /Mateo wrote "Kuya Nonoy" as their discipler/ })).toHaveAttribute("href", "/admin/members/mateo?from=names")
  })
})

describe("everyone", () => {
  it("says who has nobody yet, newest first, and one tap gives them someone", async () => {
    await open()
    await tap("Everyone")
    expect(window.location.search).toBe("?view=everyone")
    // The map says five: it counts whoever is waiting for somebody, and that isn't a leader.
    expect(screen.getByRole("heading", { name: "5 people don't have a discipler yet, and neither does 1 leader" })).toBeInTheDocument()
    const names = () => screen.getAllByRole("button", { name: /^Choose a discipler for/ }).map((button) => button.getAttribute("aria-label")!.split(" ").at(-1))
    expect(names()).toEqual(["Chloe", "Eli", "Tim", "Nate", "Hannah", "Pao"])
    // Somebody has been named already, which says more than when they were last here.
    expect(screen.getByRole("button", { name: "Choose a discipler for Eli" }).closest("li")).toHaveTextContent(/Eli Elijah Quiambao.*Wrote "kuya pao"/)
    await tap("Choose a discipler for Chloe")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Hannah.*Disciples Kyla/ }))
    await once(() => expect(toasts).toMatchObject([{ message: "Hannah disciples Chloe now" }]))
    expect(names()).not.toContain("Chloe")
    await once(() => expect(screen.getByRole("heading", { name: "4 people don't have a discipler yet, and neither does 1 leader" })).toHaveFocus())
    await tap("No Lifeline")
    expect(screen.getByRole("heading", { name: "3 people aren't in a Lifeline yet" })).toBeInTheDocument()
    await tap("Add Tim to a Lifeline")
    await tap(/^Parang Lifeline/, dialog())
    await once(() => expect(server.saved.at(-1)).toMatchObject({ method: "PATCH", url: "/api/admin/lifelines/parang" }))
  })

  it("shows twenty at first, and goes on from there", async () => {
    window.history.replaceState(null, "", "/admin/disciples?view=everyone&show=everybody")
    await open(everything({ people: Array.from({ length: 23 }, (_, i) => aPerson(`P${i}`, "Cruz")) }), { memberId: "p0" })
    expect(screen.getAllByRole("listitem")).toHaveLength(20)
    await tap("Show 3 more")
    expect(screen.getAllByRole("listitem")).toHaveLength(23)
    expect(screen.getByRole("link", { name: /P20 Cruz/ })).toHaveFocus()
  })

  it("comes from the one request, whichever view is open", async () => {
    await open()
    for (const view of ["Lifelines", "Everyone", "Mine"]) await tap(view)
    expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/admin/disciples")).toHaveLength(1)
    expect(window.location.search).toBe("")
  })
})

describe("with nothing there yet", () => {
  it("makes a leader want to begin", async () => {
    await open(everything({ people: [aPerson("Paolo", "Marasigan"), aPerson("Chloe", "Natividad")] }))
    expect(screen.getByRole("heading", { name: "Who will you walk with?" })).toBeInTheDocument()
    await tap("Choose someone")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Chloe/ }))
    expect(card(/Chloe Natividad/)).toBeInTheDocument()
    await tap("Lifelines")
    expect(screen.getByRole("heading", { name: "No Lifelines yet" })).toBeInTheDocument()
  })

  it("says who has to do what before the update has run", async () => {
    await open(everything({ enabled: false }))
    expect(screen.getByText(/Ask an admin to run it/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mine" })).not.toBeInTheDocument()
  })
})
