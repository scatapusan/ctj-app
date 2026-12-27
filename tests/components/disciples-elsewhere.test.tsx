// @vitest-environment jsdom
import { readFileSync } from "node:fs"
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

import { dropMeeting } from "@/components/admin/disciples/meeting-draft"
import { FollowUp } from "@/components/admin/follow-up/follow-up"
import { Home } from "@/components/admin/home/home"
import { recordAsCsv } from "@/components/admin/people/export-record"
import { PersonPage } from "@/components/admin/people/person-page"
import type { CarePerson, DisciplesResponse, FollowUpsResponse, HomeResponse, PersonDetail, PersonDiscipling } from "@/lib/api-types"
import { disciplingOf } from "@/lib/discipling-rules"
import { asLeader, aServer, DATA, dialog, once, PEOPLE, said, server, tap } from "../helpers/disciples-page"
import { aMeeting, STUDIES } from "../helpers/disciples"

beforeEach(() => {
  toasts.length = 0
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T17:00:00+08:00") })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const nameOf = (id: string) => {
  const person = PEOPLE.find((one) => one.memberId === id)
  return person ? `${person.firstName} ${person.lastName}` : null
}
const MET = [
  aMeeting("dec-19", "2026-12-19", ["paolo", "joshua", "nathaniel"], { lifelineId: "concepcion", studyId: "the-way" }),
  aMeeting("dec-16", "2026-12-16", ["joshua"], { studyId: "who-is-this-man" }),
]
const theirs = (id: string) => disciplingOf(id, { links: DATA.links, lifelines: DATA.lifelines, met: MET, studies: STUDIES }, nameOf)

function detailOf(id: string, member: Partial<PersonDetail["member"]> = {}, discipling: PersonDiscipling | null = theirs(id)): PersonDetail {
  const { firstName, lastName, nickname, minor } = PEOPLE.find((one) => one.memberId === id)!
  return {
    member: {
      id, email: `${id}@example.com`, first_name: firstName, middle_name: null, last_name: lastName, nickname, birthdate: minor ? "2012-01-01" : "2000-01-01",
      contact_number: "09175550001", facebook_link: null, address: null, photo_url: null, photo_path: null, discipler_name: null, disciples: null,
      prospect_disciples: null, lifeline_leader: null, lifeline_co_leaders: null, lifeline_members: null, ministry_involvements: "Music", is_youth_ya_core: false,
      is_admin: false, completed_reach: false, completed_fresh_start: false, completed_freedom_day: false, completed_grand_day: false, baptized_in_water: false,
      gender: null, marital_status: null, spouse_name: null, children_names: null, father_name: null, mother_name: null, emergency_contact_name: null,
      emergency_contact_number: "09185550002", occupation: null, date_joined_ctjcc: null, spiritual_birthday: null, member_group: null, is_guest: false,
      privacy_consent_at: null, invited_by: null, created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z", ...member,
    },
    group: "youth", age: 20, minor, signUpGuardian: null, steps: 1, kind: "steady", attendance: [], year: [], pinUnset: false, followUps: [], talks: [], discipling, sheet: false,
  }
}

describe("a person's page", () => {
  async function open(detail: PersonDetail, data: DisciplesResponse = DATA, leader?: Parameters<typeof asLeader>[1]) {
    aServer({ [`/api/admin/members/${detail.member.id}`]: detail, "/api/admin/disciples": data })
    asLeader(<PersonPage id={detail.member.id} />, leader)
    await screen.findByRole("heading", { name: "Details" })
  }
  const part = () => screen.getByRole("heading", { name: "Discipleship" }).closest("section")!

  it("says when somebody last talked with them, and lets a wrong one go", async () => {
    const talks = [
      { id: "t2", day: "2026-12-22", how: "called" as const, by: { memberId: "paolo", name: "Paolo Marasigan" } },
      { id: "t1", day: "2026-12-02", how: "talked" as const, by: { memberId: "hannah", name: "Hannah Pascual" } },
    ]
    const withTalk = { ...DATA, people: DATA.people.map((one) => (one.memberId === "joshua" ? { ...one, talked: { day: "2026-12-22", how: "called" as const, by: "paolo" } } : one)) }
    await open({ ...detailOf("joshua"), talks }, withTalk)
    await once(() => expect(part()).toHaveTextContent(/Keeping in touch\s*Talked: Dec 22, you called/))
    await tap("We talked", part())
    expect(part()).toHaveTextContent(/Talked: today, with you/)
    await once(() => expect(server.saved.map(said)).toEqual([["POST", "talks", { personId: "joshua", day: "2026-12-26", how: "talked", now: true }]]))

    await tap("Show each talk", part())
    // Hannah's is hers, or an admin's, to take away.
    expect(within(part()).getAllByRole("button", { name: /^Remove: / }).map((one) => one.getAttribute("aria-label")!.replace(/\u00a0/g, " "))).toEqual(["Remove: today, with you", "Remove: Dec 22, you called"])
    expect(part()).toHaveTextContent("Dec 2, with Hannah Pascual")
    await tap(/^Remove: Dec.22, you called/, part())
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Remove this talk\?.*Dec 22, you called\./)
    await tap("Remove", screen.getByRole("alertdialog"))
    await once(() => expect(server.saved.at(-1)).toMatchObject({ method: "DELETE", url: "/api/admin/talks", body: { id: "t2" } }))
    expect(within(part()).queryByRole("button", { name: /^Remove: Dec.22/ })).toBeNull()
  })

  it("has every talk, a few at first", async () => {
    const talks = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, day: `2026-11-${20 - i}`, how: "talked" as const, by: null }))
    await open({ ...detailOf("joshua"), talks })
    await once(() => expect(within(part()).getByRole("button", { name: "Show each talk" })).toBeInTheDocument())
    await tap("Show each talk", part())
    expect(part()).toHaveTextContent(/Nov 15/)
    expect(part()).not.toHaveTextContent(/Nov 14/)
    await tap("Show all 9", part())
    expect(part()).toHaveTextContent(/Nov 12/)
    expect(within(part()).queryByRole("button", { name: /^Show all 9/ })).toBeNull()
  })

  it("says who disciples them, their Lifeline, and when they met and what they read", async () => {
    await open(detailOf("joshua"))
    expect(within(part()).getByRole("link", { name: "You" })).toHaveAttribute("href", "/admin/members/paolo")
    expect(within(part()).getByRole("link", { name: /Concepcion Lifeline Co-leader/ })).toHaveAttribute("href", "/admin/disciples/lifelines/concepcion")
    const [last, before] = within(part()).getAllByRole("listitem")
    expect(last).toHaveTextContent(/Dec 19 at Concepcion Lifeline.*The way.*John 14:1-9/)
    expect(before).toHaveTextContent(/Dec 16 with you.*Who is this man.*Mark 4:35-41/)
    // The evening of a Lifeline is put right on its own page, where everyone who was there is.
    expect(within(last).queryByRole("button")).not.toBeInTheDocument()
    expect(within(before).getByRole("button", { name: /^Change Dec\s16$/ })).toBeInTheDocument()
  })

  it("has a one on one to put right, where the guide says it is", async () => {
    const answer = readFileSync("docs/leaders-guide.md", "utf8").match(/^\*\*I recorded the wrong day.*$/m)![0]
    const [, heading] = answer.match(/If it was one on one, open their page in \*\*People\*\*, and do the same under \*\*(.+?)\*\*/)!
    await open(detailOf("joshua"))
    const met = within(part()).getByRole("heading", { name: heading }).parentElement!.parentElement!
    expect(within(met).getByRole("button", { name: /^Change Dec\s16$/ })).toHaveTextContent("Change")
  })

  it("is where a leader takes someone on, with what they wrote until then", async () => {
    await open(detailOf("elijah", { discipler_name: "kuya pao", lifeline_leader: "Kuya Paolo" }))
    expect(part()).toHaveTextContent('No discipler yetThey wrote: "kuya pao"')
    expect(part()).toHaveTextContent('Not in a Lifeline yetThey wrote: "Kuya Paolo" as their Lifeline leader')
    await tap("I'll disciple them")
    expect(within(part()).getByRole("link", { name: "You" })).toBeInTheDocument()
    expect(part()).not.toHaveTextContent("kuya pao")
    await once(() => expect(toasts).toMatchObject([{ message: "Eli is your disciple now", description: expect.stringContaining("Make sure a parent knows") }]))
    await tap("Add to a Lifeline")
    await tap(/^Concepcion/, dialog())
    expect(within(part()).getByRole("link", { name: "Concepcion Lifeline" })).toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([
      ["POST", "disciples", { disciplerId: "paolo", discipleId: "elijah", kind: "disciple" }],
      ["PATCH", "lifelines/concepcion", { join: [{ memberId: "elijah", role: "member" }] }],
    ]))
  })

  it("lets a leader say that what they wrote is nobody, or not anymore", async () => {
    await open(detailOf("elijah", { discipler_name: "kuya pao", lifeline_leader: "Kuya Paolo" }))
    await userEvent.click(await within(part()).findByRole("button", { name: 'Remove "kuya pao"' }))
    expect(part()).not.toHaveTextContent("kuya pao")
    await tap('Remove "Kuya Paolo"')
    expect(part()).not.toHaveTextContent("Kuya Paolo")
    await once(() => expect(toasts).toMatchObject([{ message: "Name removed" }, { message: "Name removed" }]))
    toasts[0].action!.onClick()
    await once(() => expect(part()).toHaveTextContent('No discipler yetThey wrote: "kuya pao"Remove'))
    await once(() => expect(server.saved.map(said)).toEqual(
      [["discipler", "kuya pao", false], ["lifelineLeader", "Kuya Paolo", false], ["discipler", "kuya pao", true]].map(([box, name, there]) => [
        "PATCH", "disciples/names", { names: [{ memberId: "elijah", box, name }], there },
      ]),
    ))
  })

  it("says who hopes to disciple them, but not to a leader on their own page", async () => {
    const links = [...DATA.links, { disciplerId: "hannah", discipleId: "timothy", kind: "prospect" as const }, { disciplerId: "hannah", discipleId: "paolo", kind: "prospect" as const }]
    await open(detailOf("timothy"), { ...DATA, links })
    await once(() => expect(part()).toHaveTextContent("You and Hannah Pascual hope to disciple them."))
    cleanup()
    await open(detailOf("paolo"), { ...DATA, links })
    await once(() => expect(within(part()).getByRole("link", { name: /Joshua Magno/ })).toBeInTheDocument())
    expect(part()).not.toHaveTextContent(/hope to disciple|hopes to disciple/)
    expect(within(part()).queryByRole("button", { name: "We met" })).not.toBeInTheDocument()
  })

  it("puts whoever they wrote first when someone else will do it", async () => {
    await open(detailOf("elijah", { discipler_name: "Hannah" }), { ...DATA, people: PEOPLE.map((one) => (one.memberId === "elijah" ? { ...one, wrote: { ...one.wrote, discipler: "ate hannah" } } : one)) })
    await tap("Someone else")
    expect(within(dialog()).getAllByRole("listitem")[0]).toHaveTextContent("Hannah")
  })

  it("records a meeting, which shows in the list at once", async () => {
    await open(detailOf("ezekiel"))
    expect(part()).toHaveTextContent("No record yet")
    await tap("We met")
    await tap("Save", dialog())
    expect(within(part()).getByRole("listitem")).toHaveTextContent(/today with you.*Who is this man/)
    await once(() => expect(toasts).toHaveLength(1))
    toasts[0].action!.onClick()
    await once(() => expect(within(part()).queryByRole("listitem")).not.toBeInTheDocument())
  })

  it("keeps no name on the phone while a meeting is being put right, and sends none", async () => {
    window.sessionStorage.clear()
    await open(detailOf("joshua"))
    server.instead = ({ method }) => (method === "POST" ? "no signal" : null)
    await tap(/^Change Dec\s16$/)
    await tap("Yesterday", dialog())
    await tap("Save", dialog())
    await once(() => expect(toasts).toMatchObject([{ kind: "error", message: "Not saved: You and Josh" }]))
    const [kept, sent] = [window.sessionStorage, server.saved].map((one) => JSON.stringify(one))
    for (const text of [kept, sent]) {
      expect(text).toContain("dec-16")
      expect(text).not.toMatch(/Marasigan|Who is this man/)
    }
    dropMeeting("paolo", { personId: "dec-16" })
  })

  it("keeps the loose text in Details only until there's a place for the real thing", async () => {
    const wrote = { discipler_name: "kuya pao", disciples: "Carl D.\nRaf" }
    await open(detailOf("elijah", wrote, null))
    const details = () => screen.getByRole("heading", { name: "Details" }).closest("section")!
    expect(screen.queryByRole("heading", { name: "Discipleship" })).not.toBeInTheDocument()
    expect(details()).toHaveTextContent("kuya pao")
    cleanup()
    await open(detailOf("elijah", wrote))
    expect(details()).not.toHaveTextContent("kuya pao")
    expect(details()).toHaveTextContent("Music")
    expect(part()).toHaveTextContent('They wrote: "Carl D., Raf"')
  })

  it("says who is left without someone, before anyone is deleted for good", async () => {
    const asked = async (detail: PersonDetail) => {
      await open(detail, DATA, { role: "admin" })
      const { firstName, lastName } = PEOPLE.find((one) => one.memberId === detail.member.id)!
      await tap(`Delete ${firstName} ${lastName}`)
      const question = (await screen.findByRole("alertdialog")).textContent
      await tap("Keep them")
      cleanup()
      return question
    }
    const hannah = { ...theirs("hannah"), disciples: [{ memberId: "kyla", name: "Kyla Evangelista" }, { memberId: "faith", name: "Faith Macaraeg" }] }
    expect(await asked(detailOf("hannah", {}, hannah))).toMatch(
      /who they walk with, and when they met.*Kyla Evangelista and Faith Macaraeg will have no discipler\. Parang Lifeline will lose a leader\. Find someone for them first, if you can\./,
    )
    expect(await asked(detailOf("joshua"))).toMatch(/Concepcion Lifeline will lose a co-leader\. Find someone/)
    // A Lifeline that closed loses nobody, and neither does one they only come to.
    const closed = { ...theirs("joshua"), lifelines: theirs("joshua").lifelines.map((one) => ({ ...one, active: false })) }
    for (const nobodys of [detailOf("nathaniel"), detailOf("joshua", {}, closed)]) expect(await asked(nobodys)).not.toMatch(/will lose|no discipler|Find someone/)
    expect(await asked(detailOf("hannah", {}, null))).not.toMatch(/walk with|will lose|no discipler/)
    expect(server.saved).toEqual([])
  })

  it("still says it all when everyone can't be loaded, and the sheet says why", async () => {
    aServer({ "/api/admin/members/joshua": detailOf("joshua") })
    server.instead = ({ url }) => (url === "/api/admin/disciples" ? { status: 500, json: { error: "Couldn't load this. Please try again." } } : null)
    asLeader(<PersonPage id="joshua" />)
    await screen.findByRole("heading", { name: "Discipleship" })
    expect(part()).toHaveTextContent("Concepcion Lifeline")
    await tap("Change their discipler")
    expect(await within(dialog()).findByText("Couldn't load this. Please try again.")).toBeInTheDocument()
  })
})

describe("the export of someone's record", () => {
  it("has who they walk with and every time they met, and nothing that was never told to them", () => {
    const detail = detailOf("timothy", { discipler_name: "Kuya Pao" })
    detail.discipling = { ...theirs("joshua"), hopedBy: [{ memberId: "hannah", name: "Hannah Pascual" }] }
    const csv = recordAsCsv(detail, "2026-12-26")
    expect(csv).toContain('"Discipleship","Discipler","Paolo Marasigan"')
    expect(csv).toContain('"Discipleship","Lifeline","Concepcion Lifeline, Co-leader"')
    expect(csv).toContain('"Met","Concepcion Lifeline, led by Paolo Marasigan, read John 14:1-9","Dec 19, 2026"')
    expect(csv).toContain('"Met","One on one, led by Paolo Marasigan, read Mark 4:35-41","Dec 16, 2026"')
    expect(csv).toContain('"Church","Discipler, as they wrote it","Kuya Pao"')
    expect(csv).not.toContain("Hannah")
    // The same for everybody, so it gives nobody away.
    expect(csv).toContain("leaders' own lists of who they hope to disciple")
    expect(recordAsCsv(detailOf("timothy", {}, null), "2026-12-26")).not.toContain("Discipleship")
  })
})

describe("following up", () => {
  const care = (id: string, more: Partial<CarePerson> = {}): CarePerson => ({
    ...PEOPLE.find((one) => one.memberId === id)!, kind: "first-timer", steps: 1, last: { eventId: "e", name: "Worship Night", day: "2026-11-28" }, invitedBy: null, latest: null, ...more,
  })
  const lists: FollowUpsResponse = { enabled: true, firstTimers: [care("chloe")], missing: [care("kyla", { kind: "missing" })], unsure: [], recentEvents: [], completeLists: 2 }
  async function open(data = DATA, chloe = care("chloe")) {
    aServer({ "/api/admin/follow-ups": { ...lists, firstTimers: [chloe] }, "/api/admin/disciples": data })
    asLeader(<FollowUp />)
    await screen.findByRole("heading", { name: "New faces" })
  }
  const card = (name: string) => screen.getByRole("button", { name: `More about ${name}` }).closest("li")!

  it("can end with a discipler: they've been reached, and Undo takes both back", async () => {
    await open()
    expect(screen.getByText("2 people to say hello to.")).toBeInTheDocument()
    await tap("More about Chloe")
    await tap("I'll disciple them", dialog())
    await once(() => expect(card("Chloe")).toHaveTextContent("You disciple them now, today"))
    expect(screen.getByText("1 person to say hello to.")).toBeInTheDocument()
    await once(() => expect(server.saved.map(said)).toEqual([
      ["POST", "disciples", { disciplerId: "paolo", discipleId: "chloe", kind: "disciple" }],
      ["POST", "follow-ups", { memberId: "chloe", action: "disciples" }],
    ]))
    toasts[0].action!.onClick()
    // Nobody had her before, so she waits for anyone again, and not for this leader.
    await once(() => expect(within(card("Chloe")).getByRole("button", { name: "I'll say hello to Chloe" })).toBeInTheDocument())
    expect(card("Chloe")).not.toHaveTextContent(/today/)
    expect(screen.getByText("2 people to say hello to.")).toBeInTheDocument()
    await once(() => expect(server.saved.slice(2).map(said)).toEqual([
      ["DELETE", "disciples", { disciplerId: "paolo", discipleId: "chloe", kind: "disciple" }],
      ["DELETE", "follow-ups", {}],
    ]))
    // The very tap that was recorded.
    expect(server.saved[3].body!.id).toBe(server.saved[1].body!.id)
  })

  it("goes back to whoever was on it before", async () => {
    await open(DATA, care("chloe", { latest: { action: "claimed", by: "Hannah", at: "2026-12-25T10:00:00+08:00" } }))
    await tap("More about Chloe")
    await tap("Add to a Lifeline", dialog())
    await tap(/^Parang/, dialog())
    await once(() => expect(card("Chloe")).toHaveTextContent("You added them to a Lifeline, today"))
    toasts[0].action!.onClick()
    await once(() => expect(card("Chloe")).toHaveTextContent("Hannah is on it, yesterday"))
    expect(card("Chloe")).not.toHaveTextContent("Parang")
    await once(() => expect(server.saved.slice(2).map(said)).toEqual([["PATCH", "lifelines/parang", { join: [], leave: ["chloe"] }], ["DELETE", "follow-ups", {}]]))
  })

  it("stays as it is when the Undo didn't get through", async () => {
    await open()
    await tap("More about Chloe")
    await tap("I'll disciple them", dialog())
    await once(() => expect(server.saved).toHaveLength(2))
    server.instead = ({ method, url }) => (method === "DELETE" && url.endsWith("follow-ups") ? "no signal" : null)
    toasts[0].action!.onClick()
    await once(() => expect(toasts.at(-1)).toMatchObject({ kind: "error", message: "Not saved for Chloe" }))
    expect(card("Chloe")).toHaveTextContent("You disciple them now, today")
  })

  it("can end in a Lifeline", async () => {
    await open()
    await tap("More about Chloe")
    await tap("Add to a Lifeline", dialog())
    await tap(/^Parang/, dialog())
    await once(() => expect(card("Chloe")).toHaveTextContent(/They're in Parang Lifeline\..*You added them to a Lifeline, today/))
    await once(() => expect(said(server.saved.at(-1)!)).toEqual(["POST", "follow-ups", { memberId: "chloe", action: "lifeline" }]))
  })

  it("says who walks with them already, and doesn't offer what they have", async () => {
    await open()
    await once(() => expect(card("Kyla")).toHaveTextContent("Hannah Pascual disciples them, and they're in Parang Lifeline."))
    await tap("More about Kyla")
    expect(within(dialog()).getByRole("button", { name: "I'll say hello" })).toBeInTheDocument()
    expect(within(dialog()).queryByRole("button", { name: "I'll disciple them" })).not.toBeInTheDocument()
    expect(within(dialog()).queryByRole("button", { name: "Add to a Lifeline" })).not.toBeInTheDocument()
  })

  it("is as it always was before the update", async () => {
    await open({ ...DATA, enabled: false, links: [], lifelines: [] })
    await tap("More about Chloe")
    expect(within(dialog()).queryByRole("button", { name: "I'll disciple them" })).not.toBeInTheDocument()
  })
})

describe("home", () => {
  const event = (more: object) => ({
    id: "e", name: "Christmas Fellowship", description: null, day: "2026-12-26", startTime: "15:00:00", location: null, mode: "checkin", visible: true, phase: "today",
    attended: 0, registered: 0, headcount: null, doorClosedAt: null, doorClosedBy: null, complete: false, studyId: null, passage: null, ...more,
  })
  const home = (more: object = {}) => ({
    today: "2026-12-26", focus: null, next: null, last: null, year: [], followUps: { waiting: 0, people: [] }, birthdays: { until: "2027-01-25", untilEvent: null, people: [] }, checks: [], prayers: { waiting: 0, serious: false },
    disciples: { waiting: 0, people: [] },
    lifelinesToday: [{ id: "concepcion", name: "Concepcion Lifeline", startTime: "19:00:00", place: "Paolo's house", study: STUDIES[3], ownStudy: false, met: null }],
    ...more,
  }) as unknown as HomeResponse
  async function open(answer: HomeResponse) {
    aServer({ "/api/admin/home": answer, "/api/admin/disciples": DATA, "/api/admin/checkin": { marks: [] } })
    asLeader(<Home origin="https://ctj.test" />)
    await screen.findByRole("link", { name: "Concepcion Lifeline" })
  }
  const order = () => screen.getAllByRole("heading").map((heading) => heading.textContent).filter((text) => /Lifeline$|Fellowship/.test(text!))

  it("has tonight's Lifeline above an event that's days away, and under one that's today", async () => {
    await open(home({ focus: { event: event({ phase: "upcoming", day: "2027-01-31" }), why: "next" } }))
    expect(order()).toEqual(["Concepcion Lifeline", "Christmas Fellowship"])
    cleanup()
    await open(home({ focus: { event: event({}), why: "today" } }))
    expect(order()).toEqual(["Christmas Fellowship", "Concepcion Lifeline"])
  })

  it("offers the reminder before it starts and We met after, and then says who was there", async () => {
    const wrote = vi.fn(async () => {})
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { clipboard: { writeText: wrote }, share: undefined }))
    await open(home())
    const main = () => screen.getByRole("article").querySelector(".bg-primary")!.textContent
    expect(main()).toBe("Tell the group")
    await tap("Tell the group")
    expect(wrote).toHaveBeenCalledWith("Lifeline tonight, 7 PM, at Paolo's house. We're reading John 15:1-11: https://ctj.test/study/the-vine")
    cleanup()
    vi.setSystemTime(new Date("2026-12-26T21:00:00+08:00"))
    await open(home())
    expect(main()).toBe("We met")
    await tap("We met")
    await tap("Everyone was there", dialog())
    await tap(/^Save/, dialog())
    expect(screen.getByRole("article")).toHaveTextContent("You met. 4 were there, and you read John 15:1-11.")
    await once(() => expect(toasts.at(-1)!.message).toBe("Concepcion Lifeline met today"))
    toasts.at(-1)!.action!.onClick()
    expect(await screen.findByRole("button", { name: "We met" })).toBeInTheDocument()
  })

  it("has nothing about it for someone who leads none today", async () => {
    aServer({ "/api/admin/home": home({ lifelinesToday: [] }) })
    asLeader(<Home origin="https://ctj.test" />)
    await screen.findByRole("heading", { name: "Nothing planned yet" })
    expect(screen.queryByText("Your Lifeline today")).not.toBeInTheDocument()
    // And nobody's data is spent on it.
    expect(vi.mocked(fetch).mock.calls.map(([url]) => url)).not.toContain("/api/admin/disciples")
  })
})

