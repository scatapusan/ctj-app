// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useState } from "react"
import { act, cleanup, screen, within } from "@testing-library/react"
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
import { dropMeeting } from "@/components/admin/disciples/meeting-draft"
import { Home } from "@/components/admin/home/home"
import type { DisciplesResponse, HomeResponse, Met } from "@/lib/api-types"
import { addDays } from "@/lib/manila"
import { asLeader, aServer, DATA, dialog, once, server, tap } from "../helpers/disciples-page"
import { aMeeting, STUDIES } from "../helpers/disciples"
import { router } from "../helpers/navigation"

/** Recording when people met, on Paolo's phone. It's Saturday, December 26, and his Lifeline meets tonight. */
beforeEach(() => {
  toasts.length = 0
  router.push.mockClear()
  Element.prototype.scrollIntoView = () => {}
  window.sessionStorage.clear()
  // What the last test tapped and didn't save. It's kept by the id of whatever it's about.
  for (const personId of ["concepcion", "joshua", "dec-19", "by-josh", "morning"]) dropMeeting("paolo", { personId })
  window.history.replaceState(null, "", "/admin/disciples")
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const withLifeline = (more: Partial<DisciplesResponse["lifelines"][number]>, data = DATA): DisciplesResponse => ({
  ...data,
  lifelines: data.lifelines.map((one) => (one.id === "concepcion" ? { ...one, ...more } : one)),
})
/** The page that's on, inside the console's frame, which stays. */
let goTo: (page: React.ReactNode) => void
function Pages({ first }: { first: React.ReactNode }) {
  const [page, setPage] = useState(first)
  goTo = (next) => act(() => setPage(next))
  return page
}
async function open(data = DATA) {
  aServer({ "/api/admin/disciples": data })
  asLeader(<Pages first={<LifelinePage id="concepcion" origin="https://ctj.test" />} />)
  await screen.findByRole("heading", { name: "Concepcion Lifeline" })
}
const save = () => tap(/^Save/, dialog())

describe("a day that's on file already", () => {
  const inSheet = (name: string | RegExp) => within(dialog()).getByRole("button", { name })
  const ticked = () => within(dialog()).getAllByRole("button", { pressed: true }).map((button) => button.textContent!.replace(/^[A-Z]{2}(?=[A-Z])/, ""))
  /** Josh, who helps lead it, was first, and forgot Zeke. */
  const byJosh = aMeeting("by-josh", "2026-12-19", ["joshua", "nathaniel"], { lifelineId: "concepcion", ledBy: "joshua", recordedBy: "joshua", passage: "Psalm 23" })

  it("says who was there and who recorded it, and is changed instead of recorded twice", async () => {
    await open(withLifeline({ met: [byJosh] }))
    await tap("We met")
    await tap("Sat, Dec 19", dialog())
    expect(dialog()).toHaveTextContent(/Josh recorded Dec.19 already\..*Psalm 23.*Josh and Nate/)
    // Nothing to fill in, and nothing to save.
    expect(within(dialog()).queryByRole("button", { name: /^Save/ })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole("heading", { name: "Who was there?" })).not.toBeInTheDocument()

    await tap("Change who was there", dialog())
    expect(dialog()).toHaveAccessibleName("Change this meeting")
    expect(dialog()).toHaveAccessibleDescription("Concepcion Lifeline. Josh recorded this.")
    expect(ticked()).toEqual(["Sat, Dec 19", "JoshMagno", "NateRobles"])
    await tap(/Zeke/, dialog())
    await save()
    // With what it was, so that whatever Josh has changed since stays.
    await once(() =>
      expect(server.saved.map(({ body }) => body)).toMatchObject([
        { id: "by-josh", day: "2026-12-19", people: ["joshua", "nathaniel", "ezekiel"], passage: "Psalm 23", was: { day: "2026-12-19", people: ["joshua", "nathaniel"], passage: "Psalm 23" } },
      ]),
    )
    await once(() => expect(toasts).toHaveLength(1))
    await act(async () => toasts[0].action!.onClick())
    await once(() => expect(server.saved[1].body).toMatchObject({ id: "by-josh", people: ["joshua", "nathaniel"], was: { people: ["joshua", "nathaniel", "ezekiel"] } }))
  })

  it("keeps whoever was tapped before that day was picked", async () => {
    await open(withLifeline({ met: [byJosh] }))
    await tap("We met")
    await tap(/Zeke/, dialog())
    await tap("Sat, Dec 19", dialog())
    await tap("Change who was there", dialog())
    expect(ticked()).toEqual(["Sat, Dec 19", "YouPao", "JoshMagno", "NateRobles", "ZekeTan"])
  })

  it("that this phone hadn't heard about comes back with the refusal, and one more tap on Save puts it right", async () => {
    await open()
    server.instead = ({ method, body }) =>
      method !== "POST" || body!.id === "by-josh" ? null : { status: 409, json: { error: "Someone already recorded that day for this Lifeline.", code: "ON_FILE", meeting: { ...byJosh, day: "2026-12-26" } } }
    await tap("We met")
    await tap(/Zeke/, dialog())
    await save()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "error", message: "Not saved: Concepcion Lifeline", description: "Josh recorded today already. Open it to add yours." }))
    act(() => toasts.at(-1)!.action!.onClick())
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("Not saved yet. Whoever you tapped is ticked here too.")
    expect(ticked()).toEqual(["Today", "YouPao", "JoshMagno", "NateRobles", "ZekeTan"])
    await save()
    await once(() => expect(server.saved.at(-1)!.body).toMatchObject({ id: "by-josh", people: ["joshua", "nathaniel", "paolo", "ezekiel"] }))
    // And Undo leaves what Josh had.
    await once(() => expect(toasts.at(-1)!.message).toBe("Concepcion Lifeline met today"))
    await act(async () => toasts.at(-1)!.action!.onClick())
    await once(() => expect(server.saved.at(-1)!.body).toMatchObject({ id: "by-josh", people: ["joshua", "nathaniel"], passage: "Psalm 23" }))
  })

  it("can't be changed by a leader who doesn't lead this Lifeline, who is told who can", async () => {
    aServer({ "/api/admin/disciples": withLifeline({ met: [byJosh] }) })
    asLeader(<LifelinePage id="concepcion" origin="https://ctj.test" />, { memberId: "hannah" })
    await userEvent.click(await screen.findByRole("button", { name: "We met" }))
    await tap("Sat, Dec 19", dialog())
    expect(dialog()).toHaveTextContent(/Josh recorded Dec.19 already\./)
    expect(dialog()).toHaveTextContent("Whoever leads this Lifeline can change it.")
    expect(within(dialog()).queryByRole("button", { name: "Change who was there" })).not.toBeInTheDocument()
  })

  it("is removed when it's gone already, and only the answer got lost", async () => {
    await open(withLifeline({ met: [byJosh] }))
    server.instead = ({ method }) => (method === "DELETE" ? { status: 404, json: { error: "That meeting was already removed." } } : null)
    await tap("Change Dec 19")
    await tap(/This didn't happen/, dialog())
    await once(() => expect(toasts).toMatchObject([{ kind: "success", message: "Meeting removed" }]))
  })

  it("leaves room for an evening somebody forgot, also once tonight is on file", async () => {
    await open(withLifeline({ met: [aMeeting("tonight", "2026-12-26", ["paolo", "joshua"], { lifelineId: "concepcion" }), byJosh] }))
    await tap("Record another day")
    // Tonight is on file, and so is last week. It begins with the one before.
    expect(within(dialog()).getByLabelText("The day you met")).toHaveValue("2026-12-12")
    await tap(/Zeke/, dialog())
    await save()
    await once(() => expect(server.saved.map(({ body }) => body)).toMatchObject([{ day: "2026-12-12", people: ["paolo", "ezekiel"], lifelineId: "concepcion" }]))
    expect(server.saved[0].body).not.toHaveProperty("was")
  })

  it("isn't where another meeting can be moved to", async () => {
    const before = aMeeting("before", "2026-12-12", ["paolo"], { lifelineId: "concepcion" })
    await open(withLifeline({ met: [byJosh, before] }))
    await tap("Change Dec 12")
    await tap("Sat, Dec 19", dialog())
    await save()
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("That day is on file already. Pick another one.")
    expect(server.saved).toEqual([])
    expect(inSheet("Everyone was there")).toBeInTheDocument()
  })
})

it("another evening is another meeting, also while the first one is still on its way", async () => {
  await open(withLifeline({ day: 5 }))
  server.instead = ({ method }) => (method === "POST" ? new Promise(() => {}) : null)
  const pressed = (name: string | RegExp) => within(dialog()).getByRole("button", { name }).getAttribute("aria-pressed")
  await tap("We met")
  expect(pressed("Yesterday")).toBe("true")
  await tap(/Zeke/, dialog())
  await save()
  // Friday isn't saved yet, as far as this phone knows. They go on with today.
  await tap("We met")
  expect([pressed("Today"), pressed(/Zeke/)]).toEqual(["true", "false"])
  await save()
  const [friday, saturday] = server.saved.map(({ body }) => body!)
  expect([friday.day, saturday.day]).toEqual(["2026-12-25", "2026-12-26"])
  expect(saturday.id).not.toBe(friday.id)
})

describe("one on one, twice on one day", () => {
  const thisMorning = aMeeting("morning", "2026-12-26", ["joshua"], { studyId: "coming-home", passage: "Luke 15:11-24" })
  const withJosh = (met: Met): DisciplesResponse => ({ ...DATA, people: DATA.people.map((one) => (one.memberId === "joshua" ? { ...one, lastMet: met, lastOneOnOne: met } : one)) })
  async function openMine(data: DisciplesResponse) {
    aServer({ "/api/admin/disciples": data })
    asLeader(<Disciples origin="https://ctj.test" />)
    await screen.findByRole("heading", { name: "Your disciples" })
    await tap("We met: Josh")
  }

  it("says first that today is on file, and changing that one is what's offered", async () => {
    await openMine(withJosh(thisMorning))
    expect(dialog()).toHaveTextContent(/You recorded today already\..*Coming home.*Luke 15:11-24/)
    expect(within(dialog()).queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    await tap("Change that one", dialog())
    expect(dialog()).toHaveAccessibleName("Change this meeting")
    expect(dialog()).toHaveTextContent("Coming home")
    await tap("Yesterday", dialog())
    await tap("Save", dialog())
    await once(() => expect(server.saved.map(({ body }) => body)).toMatchObject([{ id: "morning", day: "2026-12-25", studyId: "coming-home" }]))
  })

  it("lets them say that it was a second time", async () => {
    await openMine(withJosh(thisMorning))
    await tap("We met twice that day", dialog())
    await tap("Save", dialog())
    await once(() => expect(server.saved).toHaveLength(1))
    expect(server.saved[0].body).toMatchObject({ day: "2026-12-26", people: ["joshua"] })
    expect(server.saved[0].body!.id).not.toBe("morning")
  })

  it("doesn't say it about somebody else's time with them", async () => {
    await openMine(withJosh({ ...thisMorning, ledBy: "hannah", recordedBy: "hannah" }))
    expect(dialog()).not.toHaveTextContent(/already/)
    expect(within(dialog()).getByRole("button", { name: "Save" })).toBeInTheDocument()
  })
})

describe("someone else was there", () => {
  const inSheet = (name: string | RegExp) => within(dialog()).getByRole("button", { name })
  async function add(typed: string, name: RegExp) {
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), typed)
    await userEvent.click(await within(dialog()).findByRole("button", { name }))
  }
  async function addNew(typed: string) {
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), typed)
    await tap("Add someone new", dialog())
    await tap("Add them", dialog())
    await within(dialog()).findByRole("button", { name: "Someone else was there" })
  }
  const meetings = () => server.saved.filter(({ url }) => url.includes("/meetups"))
  const inIt = () => screen.getByRole("heading", { name: /^Who's in it/ }).textContent

  it("is ticked and marked as new, and closing the sheet saves nothing about them", async () => {
    await open()
    await tap("We met")
    await add("tim", /Timothy/)
    expect(inSheet(/Tim.*New here/)).toHaveAttribute("aria-pressed", "true")
    // Nobody disciples him and he has no Lifeline, so most likely he stays. It says so, and one tap says otherwise.
    const choice = within(within(dialog()).getByRole("group", { name: "Will Tim come again?" }))
    expect(choice.getByRole("button", { pressed: true })).toHaveTextContent("Comes from now on")
    await addNew("dodong salazar")
    await tap("Close", dialog())
    expect(inIt()).toBe("Who's in it 4")
    expect(server.saved.map(({ url, body }) => [url, body!.ask])).toEqual([["/api/admin/members", true]])
  })

  it("may only be visiting, as whoever has another Lifeline most likely is: on that evening's list, and not in the Lifeline", async () => {
    await open()
    await tap("We met")
    await add("kyla", /Kyla/)
    expect(within(within(dialog()).getByRole("group", { name: "Will Kyla come again?" })).getByRole("button", { pressed: true })).toHaveTextContent("Only this time")
    await add("tim", /Timothy/)
    await userEvent.click(within(within(dialog()).getByRole("group", { name: "Will Tim come again?" })).getByRole("button", { name: "Only this time" }))
    await save()
    await once(() => expect(meetings()).toMatchObject([{ body: { people: ["paolo", "kyla", "timothy"], join: [] } }]))
    expect(inIt()).toBe("Who's in it 4")
    expect(screen.getByRole("heading", { name: "When you met" }).closest("section")).toHaveTextContent(/Sat, Dec 26.*Kyla, Pao and Tim/)
    await once(() => expect(toasts.at(-1)!.description).toBe("3 were there, John 15:1-11"))
    // Changing it later doesn't ask about a visitor again, or put him in.
    await tap("Change who was there")
    expect(inSheet(/Tim/)).not.toHaveTextContent("New here")
    expect(within(dialog()).queryByRole("group", { name: /come again/ })).not.toBeInTheDocument()
  })

  it("isn't sent at all when they've been tapped off again", async () => {
    await open()
    await tap("We met")
    await add("tim", /Timothy/)
    await addNew("dodong salazar")
    await tap(/Tim/, dialog())
    await tap(/Dodong/, dialog())
    expect(within(dialog()).queryByRole("group", { name: /come again/ })).not.toBeInTheDocument()
    await save()
    await once(() => expect(meetings()).toMatchObject([{ body: { people: ["paolo"], join: [], newcomers: [] } }]))
    expect(inIt()).toBe("Who's in it 4")
  })

  it("joins with the meeting, and Undo takes them out with it. A new name stays on file, and that's said", async () => {
    await open()
    await tap("We met")
    await add("tim", /Timothy/)
    await addNew("dodong salazar")
    await save()
    expect(inIt()).toBe("Who's in it 6")
    await once(() => expect(toasts.at(-1)).toMatchObject({ message: "Concepcion Lifeline met today", description: "3 were there, John 15:1-11. Dodong and Tim come from now on." }))
    const { id, join } = meetings()[0].body as { id: string; join: string[] }
    const onFile = { ...DATA, people: [{ ...DATA.people[0], memberId: join[1], firstName: "Dodong", lastName: "Salazar", nickname: null }, ...DATA.people] }
    server.instead = ({ url }) => (url === "/api/admin/disciples" ? { json: onFile } : null)
    await act(async () => toasts.at(-1)!.action!.onClick())
    expect(inIt()).toBe("Who's in it 4")
    expect(screen.getByRole("button", { name: "We met" })).toBeInTheDocument()
    await once(() => expect(meetings()[1]).toMatchObject({ method: "DELETE", url: `/api/admin/meetups/${id}`, body: { leave: join } }))
    expect(toasts.at(-1)).toMatchObject({ kind: "info", message: "Dodong is still on file", description: "Not in the Lifeline. An admin can delete them." })
  })

  it("is put back as it was when it couldn't be saved, and a second try is the same meeting and the same people", async () => {
    await open()
    await tap("We met")
    await add("tim", /Timothy/)
    await addNew("dodong salazar")
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await save()
    await once(() => expect(toasts.at(-1)).toMatchObject({ message: "Not saved: Concepcion Lifeline", action: { label: "Try again" } }))
    expect(inIt()).toBe("Who's in it 4")
    server.instead = () => null
    await act(async () => toasts.at(-1)!.action!.onClick())
    await once(() => expect(meetings()).toHaveLength(2))
    expect(meetings()[1].body).toEqual(meetings()[0].body)
    expect(inIt()).toBe("Who's in it 6")
  })

  it("can be added to an evening that's on file, and Undo puts that evening back without them", async () => {
    await open()
    await tap("Change Dec 19")
    await add("tim", /Timothy/)
    await save()
    await once(() => expect(meetings()[0].body).toMatchObject({ id: "dec-19", people: ["paolo", "joshua", "nathaniel", "timothy"], join: ["timothy"] }))
    await once(() => expect(toasts).toHaveLength(1))
    await act(async () => toasts[0].action!.onClick())
    await once(() => expect(meetings()[1].body).toMatchObject({ id: "dec-19", people: ["paolo", "joshua", "nathaniel"], leave: ["timothy"] }))
  })
})

describe("what's been tapped and isn't saved yet", () => {
  /** As a page that has just loaded: nothing is in memory. That's also what's left when the phone threw it away. */
  async function load({ memberId = "paolo", data = DATA } = {}) {
    cleanup()
    toasts.length = 0
    vi.resetModules()
    const [fresh, page] = await Promise.all([import("../helpers/disciples-page"), import("@/components/admin/disciples/lifeline-page")])
    const { saved } = server
    aServer({ "/api/admin/disciples": data })
    server.saved = saved
    fresh.asLeader(<page.LifelinePage id="concepcion" origin="https://ctj.test" />, { memberId })
    await screen.findByRole("heading", { name: "Concepcion Lifeline" })
  }
  const ticked = () => ["Josh", "Nate", "Zeke"].filter((name) => within(dialog()).getByRole("button", { name: new RegExp(name) }).getAttribute("aria-pressed") === "true")
  const noSignal = () => void (server.instead = ({ method }) => (method === "POST" ? "no signal" : null))

  beforeEach(async () => {
    server.saved = []
    await load()
  })

  it("is still there after the phone threw the page away, and it's ids that were kept, never a name", async () => {
    await tap("We met")
    await tap(/Zeke/, dialog())
    await tap(/Nate/, dialog())
    const kept = JSON.stringify({ ...window.sessionStorage })
    expect(kept).toContain("ezekiel")
    for (const { firstName, lastName, nickname } of DATA.people) for (const name of [lastName, nickname ?? lastName, `${firstName} `]) expect(kept).not.toContain(name)
    expect(kept).not.toMatch(/Lifeline"|Paolo's/)

    await load()
    // They hadn't tried to save it, so there's nothing to warn them about.
    expect(toasts).toEqual([])
    await tap("We met")
    expect(ticked()).toEqual(["Nate", "Zeke"])
  })

  it("says so when it was never saved, once, and opens with all of it. Saved, it's gone from the phone", async () => {
    noSignal()
    await tap("We met")
    await tap(/Zeke/, dialog())
    await save()
    await once(() => expect(toasts).toMatchObject([{ message: "Not saved: Concepcion Lifeline", description: "No signal. Check your connection and try again.", action: { label: "Try again" } }]))

    await load()
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved: Concepcion Lifeline", description: "Open it, and save it again.", action: { label: "Open it" } }]))
    act(() => toasts[0].action!.onClick())
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("This isn't saved yet.")
    expect(ticked()).toEqual(["Zeke"])
    await save()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "success", message: "Concepcion Lifeline met today" }))
    const [first, second] = server.saved.map(({ body }) => body)
    expect(second).toEqual(first)
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("says so too when the page was gone before there was an answer", async () => {
    server.instead = ({ method }) => (method === "POST" ? new Promise(() => {}) : null)
    await tap("We met")
    await save()
    await load()
    await once(() => expect(toasts).toMatchObject([{ kind: "error", description: "Open it, and save it again." }]))
  })

  it("is quiet when it was saved after all, and only the answer got lost", async () => {
    noSignal()
    await tap("We met")
    await save()
    await once(() => expect(toasts).toHaveLength(1))
    const { id } = server.saved[0].body!
    await load({ data: withLifeline({ met: [aMeeting(id as string, "2026-12-26", ["paolo"], { lifelineId: "concepcion" })] }) })
    expect(await screen.findByText(/^You met today/)).toBeInTheDocument()
    expect(toasts).toEqual([])
    expect(window.sessionStorage).toHaveLength(0)
  })

  it("doesn't keep the name of someone who isn't on file, and says to add them again", async () => {
    await tap("We met")
    await tap("Someone else was there", dialog())
    await userEvent.type(within(dialog()).getByRole("searchbox"), "dodong salazar")
    await tap("Add someone new", dialog())
    await userEvent.type(screen.getByLabelText(/Cellphone/), "09175550901")
    await tap("Add them", dialog())
    await tap(await within(dialog()).findByText("Zeke").then(() => /Zeke/), dialog())
    const kept = JSON.stringify({ ...window.sessionStorage })
    expect(kept).toContain("ezekiel")
    expect(kept).not.toMatch(/Dodong|Salazar|0917/i)
    // Closed and opened again on the same page, he's still there.
    await tap("Close", dialog())
    await tap("We met")
    expect(within(dialog()).getByRole("button", { name: /Dodong/ })).toHaveAttribute("aria-pressed", "true")

    await load()
    await tap("We met")
    expect(within(dialog()).getByRole("alert")).toHaveTextContent("Whoever you typed in as new isn't here anymore. Add them again.")
    expect(ticked()).toEqual(["Zeke"])
    expect(within(dialog()).getByRole("button", { name: /^Save/ })).toHaveTextContent("Save, 2 were there")
  })

  it("is only for the leader who tapped it", async () => {
    noSignal()
    await tap("We met")
    await tap(/Zeke/, dialog())
    await save()
    await once(() => expect(toasts).toHaveLength(1))
    await load({ memberId: "hannah" })
    await tap("We met")
    expect(toasts).toEqual([])
    expect(ticked()).toEqual([])
  })

  it("is about the day it was, the morning after. What they never tried to save isn't", async () => {
    await tap("We met")
    await tap(/Zeke/, dialog())
    const tomorrow = { ...DATA, today: "2026-12-27" }
    await load({ data: tomorrow })
    await tap("We met")
    expect(ticked()).toEqual([])
    await tap(/Nate/, dialog())
    noSignal()
    await save()
    await once(() => expect(toasts).toHaveLength(1))
    await load({ data: { ...DATA, today: "2026-12-28" } })
    await once(() => expect(toasts).toHaveLength(1))
    act(() => toasts[0].action!.onClick())
    expect(ticked()).toEqual(["Nate"])
    // It was about Saturday, the last time they usually meet, on Sunday. It still is.
    expect(within(dialog()).getByRole("button", { name: "Sat, Dec 26" })).toHaveAttribute("aria-pressed", "true")
  })
})

describe("what it says", () => {
  it("about a Lifeline the leader isn't in is what they do, not what you do", async () => {
    const lazarus = DATA.lifelines[0].met[0]
    const data = withLifeline({ met: [aMeeting("tonight", "2026-12-26", ["paolo", "joshua"], { lifelineId: "concepcion", studyId: "the-vine" }), lazarus] })
    aServer({ "/api/admin/disciples": data })
    asLeader(<LifelinePage id="concepcion" origin="https://ctj.test" />, { memberId: "hannah", role: "admin" })
    expect(await screen.findByText(/^They met today/)).toHaveTextContent("They met today. 2 were there, and they read John 15:1-11.")
    expect(screen.getByRole("heading", { name: "What they're reading" }).closest("section")).toHaveTextContent("They read this on Dec 26")
    expect(screen.getByRole("heading", { name: "When they met" })).toBeInTheDocument()
    await tap("Change what they're reading")
    expect(dialog()).toHaveAccessibleName("What will they read?")
    expect(within(dialog()).getByRole("button", { name: /The way/ })).toHaveTextContent("They read this on Dec 19")
    await tap("Close", dialog())
    await tap("Change who was there")
    expect(dialog()).toHaveTextContent("What did they read?")
    await tap("Close", dialog())
    // Nothing on the page or in it is about "you", but for what the messages to the group say.
    expect(document.body.textContent).not.toMatch(/\byou(?:'re| met| read)\b/i)
  })

  it("on the buttons about someone in a Lifeline is what they do, and nobody loses it without being named", async () => {
    await open()
    const buttons = () => within(dialog()).getAllByRole("button").map((button) => button.textContent).filter(Boolean)
    await tap(/Ezekiel/)
    expect(dialog()).toHaveAccessibleDescription("Comes to it. No record yet.")
    // Pao goes on leading it.
    expect(buttons()).toEqual(["Make Zeke a leader too", "Make Zeke a co-leader", "Take Zeke out"])
    await tap("Close", dialog())
    await tap(/Joshua/)
    expect(buttons()).toEqual(["Make Josh a leader too", "Josh just comes", "Take Josh out"])
    await tap("Josh just comes", dialog())
    await once(() => expect(server.saved.map(({ body }) => body)).toEqual([{ join: [{ memberId: "joshua", role: "member" }] }]))
    // With nobody else leading it, it's simply the leader.
    await tap(/Paolo/)
    expect(buttons()).toEqual(["Make Pao a co-leader", "Pao just comes", "Take Pao out"])
    await tap("Pao just comes", dialog())
    await tap(/Joshua/)
    expect(buttons()[0]).toBe("Make Josh the leader")
    expect(within(dialog()).getByRole("link", { name: "Open their page" })).toHaveAttribute("href", expect.stringContaining("/admin/members/joshua"))
  })
})

describe("a Lifeline with nobody in it but its leader", () => {
  const alone = { people: [{ memberId: "paolo", role: "leader" as const }] }
  const parts = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)

  it("wants its people first, and nothing else is in the way until somebody is in it", async () => {
    await open(withLifeline({ ...alone, met: [] }))
    const add = screen.getAllByRole("button", { name: "Add people" })
    expect(add).toHaveLength(1)
    // Where We met is later on: the one big button, right under the name.
    expect(add[0].closest("header")).toHaveTextContent("Concepcion Lifeline")
    expect(add[0]).toHaveClass("bg-primary", "min-h-14")
    expect(screen.queryByRole("button", { name: "We met" })).not.toBeInTheDocument()
    expect(parts()).toEqual(["Who's in it 1"])

    await tap("Add people")
    await userEvent.click(within(dialog()).getByRole("button", { name: /Chloe/ }))
    await tap("Done", dialog())
    expect(screen.getByRole("button", { name: "We met" })).toHaveClass("bg-primary")
    expect(parts()).toEqual(["What you're reading", "For the group chat", "Who's in it 2", "When you met"])
    expect(screen.getAllByRole("button", { name: "Add people" })).toHaveLength(1)
  })

  it("still has when they met, once the others have left", async () => {
    await open(withLifeline(alone))
    expect(screen.getByRole("button", { name: "Add people" })).toHaveClass("bg-primary")
    expect(parts()).toEqual(["Who's in it 1", "When you met"])
  })
})

describe("a Lifeline that has met more often than the page comes with", () => {
  /** 22 Saturdays, back from December 19 to July 25. The page gets the latest twelve. */
  const saturdays = Array.from({ length: 22 }, (_, i) => aMeeting(`week-${i}`, addDays("2026-12-19", -7 * i), ["paolo", "joshua"], { lifelineId: "concepcion", studyId: i === 20 ? "coming-home" : null }))
  const data = withLifeline({ met: saturdays.slice(0, 12), earlier: true, read: { "coming-home": saturdays[20].day } })
  async function openIt() {
    await open(data)
    server.instead = ({ method, url }) => (method === "GET" && url === "/api/admin/lifelines/concepcion" ? { json: { met: saturdays } } : null)
  }
  const past = () => screen.getByRole("heading", { name: "When you met" }).closest("section")!
  const rows = () => within(past()).getAllByRole("listitem")
  const more = () => userEvent.click(within(past()).getByRole("button", { name: "Show earlier ones" }))
  const asked = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/admin/lifelines/concepcion").length

  it("shows all of them, and asks for the ones it doesn't have when somebody wants to see them", async () => {
    await openIt()
    expect(rows()).toHaveLength(4)
    await more()
    expect(rows()).toHaveLength(12)
    expect(asked()).toBe(0)
    await more()
    await once(() => expect(rows()).toHaveLength(22))
    expect(asked()).toBe(1)
    expect(rows().at(-1)).toHaveTextContent(/Sat, Jul 25.*Josh and Pao/)
    expect(within(past()).queryByRole("button", { name: "Show earlier ones" })).not.toBeInTheDocument()
  })

  it("says when they can't be loaded, and tries again", async () => {
    await openIt()
    const usual = server.instead
    await more()
    server.instead = ({ method }) => (method === "GET" ? { status: 500, json: { error: "Couldn't load when they met. Please try again." } } : null)
    await more()
    expect(await within(past()).findByRole("alert")).toHaveTextContent("Couldn't load when they met.")
    expect(rows()).toHaveLength(12)
    server.instead = usual
    await more()
    await once(() => expect(rows()).toHaveLength(22))
    expect(within(past()).queryByRole("alert")).not.toBeInTheDocument()
  })

  it("keeps an old one right when it's changed, removed and put back, though the server doesn't send it by itself", async () => {
    await openIt()
    await more()
    await more()
    const last = () => rows().at(-1)!
    await once(() => expect(last()).toHaveTextContent("Jul 25"))
    await tap("Change Jul 25")
    await tap(/Zeke/, dialog())
    await save()
    const refreshed = () => vi.mocked(fetch).mock.calls.filter(([url]) => url === "/api/admin/disciples").length
    await once(() => expect(refreshed()).toBe(2))
    expect(last()).toHaveTextContent(/Jul 25.*Josh, Pao and Zeke/)
    await tap("Change Jul 25")
    await tap(/This didn't happen/, dialog())
    await once(() => expect(last()).toHaveTextContent("Aug 1"))
    await once(() => expect(toasts.at(-1)!.message).toBe("Meeting removed"))
    await act(async () => toasts.at(-1)!.action!.onClick())
    expect(last()).toHaveTextContent(/Jul 25.*Josh, Pao and Zeke/)
  })

  it("knows a lesson they read long before those", async () => {
    await openIt()
    await tap("Change what you're reading")
    expect(within(dialog()).getByRole("button", { name: /Coming home/ })).toHaveTextContent("You read this on Aug 1")
    await tap("Close", dialog())
    await tap("We met")
    await tap("Change", dialog())
    expect(within(dialog()).getByRole("button", { name: /Coming home/ })).toHaveTextContent("You read this on Aug 1")
    expect(within(dialog()).getByRole("button", { name: /The way/ })).not.toHaveTextContent("You read this")
  })
})

describe("what a message can still do when its page has been left", () => {
  const tonight = aMeeting("tonight", "2026-12-26", ["paolo", "joshua", "ezekiel"], { lifelineId: "concepcion", passage: "John 15:1-11" })
  const home = (met: Met | null) =>
    ({
      today: "2026-12-26", focus: null, next: null, last: null, year: [], followUps: { waiting: 0, people: [] }, birthdays: { until: "2027-01-25", untilEvent: null, people: [] }, checks: [],
      disciples: { waiting: 0, people: [] }, prayers: { waiting: 0, serious: false },
      lifelinesToday: [{ id: "concepcion", name: "Concepcion Lifeline", startTime: null, place: null, study: STUDIES[3], ownStudy: false, met }],
    }) as unknown as HomeResponse

  /** Paolo records tonight on the Lifeline's page. By the time he's on another one, the server has it too. */
  async function recordTonight() {
    await open()
    await tap("We met")
    await tap("Everyone was there", dialog())
    await save()
    await once(() => expect(toasts.at(-1)!.message).toBe("Concepcion Lifeline met today"))
    const met = { ...tonight, id: server.saved[0].body!.id as string }
    const onFile = () => !server.saved.some(({ method }) => method === "DELETE")
    server.instead = ({ url }) => {
      if (url === "/api/admin/home") return { json: home(onFile() ? met : null) }
      return url === "/api/admin/disciples" && onFile() ? { json: withLifeline({ met: [met, ...DATA.lifelines[0].met] }) } : null
    }
    return met
  }
  const undo = () => act(async () => toasts.at(-1)!.action!.onClick())
  const youMet = () => screen.findByText(/^You met\./)
  const asked = (url: string) => vi.mocked(fetch).mock.calls.filter(([one]) => one === url).length

  it("Undo takes it off the page that's on by then, on Home", async () => {
    await recordTonight()
    goTo(<Home origin="https://ctj.test" />)
    expect(await youMet()).toBeInTheDocument()
    await undo()
    expect(screen.getByRole("button", { name: "We met" })).toBeInTheDocument()
    expect(screen.queryByText(/^You met\./)).not.toBeInTheDocument()
    await once(() => expect(server.saved.at(-1)!.method).toBe("DELETE"))
  })

  it("Undo takes it off the page that's on by then, on Disciples, and that page asks the server again", async () => {
    await recordTonight()
    goTo(<Disciples origin="https://ctj.test" />)
    expect(await youMet()).toBeInTheDocument()
    const before = asked("/api/admin/disciples")
    await undo()
    expect(screen.getByRole("button", { name: "We met" })).toBeInTheDocument()
    await once(() => expect(asked("/api/admin/disciples")).toBe(before + 1))
  })

  it("a page that was still loading when it was undone shows it for a moment, and asks again", async () => {
    const met = await recordTonight()
    let answer = () => {}
    server.instead = ({ url }) =>
      url !== "/api/admin/home" ? null : asked(url) > 1 ? { json: home(null) } : new Promise((resolve) => (answer = () => resolve({ json: home(met) })))
    goTo(<Home origin="https://ctj.test" />)
    await undo()
    answer()
    expect(await youMet()).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "We met" }, { timeout: 3000 })).toBeInTheDocument()
  })

  it("Open it opens on whatever page can, and goes to Disciples from one that can't", async () => {
    await open()
    server.instead = ({ method }) => (method === "POST" ? { status: 500, json: { error: "Couldn't save that. Please try again." } } : null)
    await tap("We met")
    await tap(/Zeke/, dialog())
    await save()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "error", action: { label: "Open it" } }))
    goTo(<p>People</p>)
    await undo()
    expect(router.push).toHaveBeenCalledWith("/admin/disciples")
    goTo(<Disciples origin="https://ctj.test" />)
    expect(await screen.findByRole("dialog")).toHaveTextContent("Couldn't save that. Please try again.")
    expect(screen.getByRole("button", { name: /Zeke/ })).toHaveAttribute("aria-pressed", "true")
  })
})
