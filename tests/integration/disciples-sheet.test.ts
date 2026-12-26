import { randomUUID } from "node:crypto"
import { inspect } from "node:util"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
const { google, GoogleAuth } = await vi.hoisted(() => import("../helpers/google-sheet"))
vi.mock("google-auth-library", () => ({ GoogleAuth }))

import { clearCookies, reply, request, startApp, withId } from "./app"
import { MEMBERS_HEADERS } from "@/lib/google-sheets"
import { manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { POST as checkIn } from "@/app/api/admin/checkin/route"
import { PATCH as retype } from "@/app/api/admin/disciples/names/route"
import { DELETE as unlink, POST as link } from "@/app/api/admin/disciples/route"
import { PATCH as changeLifeline } from "@/app/api/admin/lifelines/[id]/route"
import { POST as startLifeline } from "@/app/api/admin/lifelines/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as takeBack } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { DELETE as deletePerson, PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { POST as someoneNew } from "@/app/api/admin/members/route"
import { POST as signUpForRetreat } from "@/app/api/attend/retreat-register/route"
import { POST as copyEverything } from "@/app/api/sheets/export/route"

/** Who walks with whom, in the Google Sheet the leaders share: as it is in the app, and not as somebody typed it long ago. */
const COLUMNS = { discipler: "Discipler / Mentor", disciples: "Disciple/s", hopes: "Prospect Disciples", leader: "Lifeline Leader/s", helpers: "Lifeline Co-Leaders", members: "Lifeline Members", number: "Contact #" }
/** What a leader reads in somebody's row. */
function row(name: string) {
  const cells = google.see("Members").find((line) => line.startsWith(`${name}|`))!.split("|")
  return Object.fromEntries(Object.entries(COLUMNS).map(([key, heading]) => [key, cells[MEMBERS_HEADERS.indexOf(heading)] ?? ""])) as Record<keyof typeof COLUMNS, string>
}
const nowSays = (name: string, wanted: Partial<ReturnType<typeof row>>) => vi.waitFor(() => expect(row(name)).toMatchObject(wanted))
/** Calls to Google about the Members tab that change something. */
const written = () => google.sent.filter((call) => /'Members'|values:batchUpdate/.test(call) && !call.startsWith("GET"))

async function begin() {
  vi.stubEnv("GOOGLE_SHEET_ID", "SHEET")
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "app@example.iam.gserviceaccount.com")
  vi.stubEnv("GOOGLE_PRIVATE_KEY", "not a key")
  clearCookies()
  __resetRateLimit()
  google.reset()
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
  expect((await copyEverything()).status).toBe(200)
}

describe("with the discipleship update", () => {
  const app = startApp()
  const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
  const lifeline = async (name: string) => (await app.sql<{ id: string }>("select id from lifelines where name = $1", [name]))[0].id
  const give = async (discipler: string, disciple: string, insteadOf?: string) =>
    (await link(request("POST", { disciplerId: await id(discipler), discipleId: await id(disciple), insteadOf: insteadOf && (await id(insteadOf)) }))).status

  beforeEach(begin)

  it("copies everyone with the people they walk with, and what they typed only where there's nobody", async () => {
    expect(row("Hannah Pascual")).toMatchObject({ discipler: "Andrea Villanueva", disciples: "Faith Macaraeg, Kyla Evangelista", leader: "Bea Santiago", helpers: "Hannah Pascual" })
    expect(row("Hannah Pascual").members).toBe("Alyssa Concepcion, Denise Aguinaldo, Faith Macaraeg, Kyla Evangelista, Princess Abad")
    expect(row("Kyla Evangelista")).toMatchObject({ discipler: "Hannah Pascual", disciples: "", leader: "Bea Santiago", helpers: "", members: "" })
    // He's in no Lifeline, and nobody has said yet who disciples him.
    const [carl] = await app.sql("select lifeline_leader from members where first_name = 'Carl'")
    expect(row("Carl Dimaculangan")).toMatchObject({ discipler: "Miguel Ocampo", leader: carl.lifeline_leader })
    const [vince] = await app.sql("select discipler_name from members where first_name = 'Vince'")
    expect(row("Vince Alcantara")).toMatchObject({ discipler: vince.discipler_name, leader: "Andrea Villanueva" })
  })

  it("never has who hopes to disciple whom, typed or connected", async () => {
    const [bea] = await app.sql("select prospect_disciples from members where first_name = 'Bea'")
    expect(bea.prospect_disciples).toContain("Aguinaldo")
    await changePerson(request("PATCH", { action: "updateDetails", fields: { nickname: "Beng" } }), withId(await id("Bea")))
    await vi.waitFor(() => expect(google.see("Members").some((line) => line.startsWith("Bea Santiago|Beng"))).toBe(true))
    for (const line of google.see("Members").slice(1)) expect(line.split("|")[MEMBERS_HEADERS.indexOf("Prospect Disciples")] ?? "").toBe("")
    // The column stays, so nobody's formulas move over by one.
    expect(google.see("Members")[0].split("|")[MEMBERS_HEADERS.indexOf("Prospect Disciples")]).toBe("Prospect Disciples")
  })

  it("hears it when someone gets a discipler, moves to another one, or has nobody anymore", async () => {
    expect(await give("Hannah", "Chloe")).toBe(200)
    await nowSays("Chloe Natividad", { discipler: "Hannah Pascual" })
    await nowSays("Hannah Pascual", { disciples: "Chloe Natividad, Faith Macaraeg, Kyla Evangelista" })
    expect(await give("Paolo", "Chloe", "Hannah")).toBe(200)
    await nowSays("Chloe Natividad", { discipler: "Paolo Marasigan" })
    // Whoever had her before, too.
    await nowSays("Hannah Pascual", { disciples: "Faith Macaraeg, Kyla Evangelista" })
    expect(row("Paolo Marasigan").disciples).toContain("Chloe Natividad")
    await unlink(request("DELETE", { disciplerId: await id("Paolo"), discipleId: await id("Chloe") }))
    await nowSays("Chloe Natividad", { discipler: "" })
    expect(row("Paolo Marasigan").disciples).not.toContain("Chloe")
    // One question to Google and one answer for all three of them.
    google.sent.length = 0
    await give("Hannah", "Chloe")
    await nowSays("Chloe Natividad", { discipler: "Hannah Pascual" })
    expect(written()).toEqual(["POST /values:batchUpdate"])
    await unlink(request("DELETE", { disciplerId: await id("Hannah"), discipleId: await id("Chloe") }))
    await nowSays("Chloe Natividad", { discipler: "" })
  })

  it("hears nothing about a hope, or about a move that was refused", async () => {
    await give("Hannah", "Chloe")
    await nowSays("Chloe Natividad", { discipler: "Hannah Pascual" })
    google.sent.length = 0
    expect(await give("Paolo", "Chloe")).toBe(409)
    await link(request("POST", { disciplerId: await id("Paolo"), discipleId: await id("Adrian"), kind: "prospect" }))
    await unlink(request("DELETE", { disciplerId: await id("Paolo"), discipleId: await id("Adrian"), kind: "prospect" }))
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(google.sent).toEqual([])
    await unlink(request("DELETE", { disciplerId: await id("Hannah"), discipleId: await id("Chloe") }))
    await nowSays("Chloe Natividad", { discipler: "" })
  })

  it("hears it when someone comes into a Lifeline, leads it, leaves it, and when it closes", async () => {
    const [concepcion, marco, elijah] = [await lifeline("Concepcion Lifeline"), await id("Marco"), await id("Elijah")]
    const change = async (body: object) => expect((await changeLifeline(request("PATCH", body), withId(concepcion))).status).toBe(200)
    await change({ join: [{ memberId: await id("Chloe"), role: "member" }] })
    await nowSays("Chloe Natividad", { leader: "Paolo Marasigan" })
    await nowSays("Paolo Marasigan", { members: expect.stringContaining("Chloe Natividad") as never })
    await change({ join: [{ memberId: marco, role: "leader" }], leave: [await id("Chloe")] })
    // Everyone in it has another name in that column now, and she has none.
    await nowSays("Elijah Quiambao", { leader: "Marco Salonga, Paolo Marasigan" })
    await nowSays("Chloe Natividad", { leader: "" })
    await change({ join: [{ memberId: marco, role: "member" }] })
    await nowSays("Elijah Quiambao", { leader: "Paolo Marasigan" })

    const [{ lifeline_leader: typed }] = await app.sql("select lifeline_leader from members where id = $1", [elijah])
    await change({ active: false })
    await nowSays("Elijah Quiambao", { leader: typed ?? "" })
    await change({ active: true })
    await nowSays("Elijah Quiambao", { leader: "Paolo Marasigan" })
    // Another day or name isn't in the sheet, so nobody's row is written for it.
    google.sent.length = 0
    await change({ place: "Church, 2nd floor" })
    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(google.sent).toEqual([])
  })

  it("hears of a new Lifeline, and of someone new in one, with everyone in it", async () => {
    const started = randomUUID()
    await startLifeline(request("POST", { id: started, name: "Nangka Lifeline", join: [{ memberId: await id("Noel"), role: "leader" }, { memberId: await id("Grace"), role: "member" }] }))
    await nowSays("Grace Atienza", { leader: "Noel Batungbakal" })
    const { body } = await reply(await someoneNew(request("POST", { lifelineId: started, clientId: randomUUID(), member: { first_name: "Dodong", last_name: "Salazar" } })))
    await vi.waitFor(() => expect(row("Dodong Salazar")).toMatchObject({ leader: "Noel Batungbakal" }))
    await nowSays("Noel Batungbakal", { members: "Dodong Salazar, Grace Atienza" })
    await app.sql("delete from lifelines where id = $1", [started])
    await app.sql("delete from members where id = $1", [body.memberId])
  })

  it("hears who comes from now on since a meeting, who was only visiting, and that it was taken back", async () => {
    const [lifelineId, meetup, dodong, rowena, chloe] = [await lifeline("Concepcion Lifeline"), randomUUID(), randomUUID(), randomUUID(), await id("Chloe")]
    const newcomers = [
      { id: dodong, first_name: "Dodong", last_name: "Salazar" },
      { id: rowena, first_name: "Rowena", last_name: "Abella" },
    ]
    const met = { id: meetup, lifelineId, day: manilaDay(), people: [await id("Paolo"), chloe, dodong, rowena], studyId: null, passage: null, newcomers }
    expect((await weMet(request("POST", { ...met, join: [chloe, dodong] }))).status).toBe(200)
    await nowSays("Paolo Marasigan", { members: expect.stringMatching(/Chloe Natividad, Dodong Salazar, /) as never })
    await nowSays("Rowena Abella", { leader: "" })
    expect([row("Chloe Natividad").leader, row("Dodong Salazar").leader]).toEqual(["Paolo Marasigan", "Paolo Marasigan"])
    // One line for each of them.
    for (const name of ["Dodong Salazar", "Rowena Abella"]) expect(google.see("Members").filter((line) => line.startsWith(`${name}|`))).toHaveLength(1)

    expect((await takeBack(request("DELETE", { leave: [chloe, dodong] }), withId(meetup))).status).toBe(200)
    await nowSays("Dodong Salazar", { leader: "" })
    await nowSays("Paolo Marasigan", { members: expect.not.stringMatching(/Chloe|Dodong/) as never })
    await app.sql("delete from members where id = any($1)", [[dodong, rowena]])
  })

  it("keeps who they walk with when a detail changes, and hears a new name in everyone's row", async () => {
    const kyla = await id("Kyla")
    await app.sql("update members set discipler_name = 'Ate Sofia, dati' where id = $1", [kyla])
    await changePerson(request("PATCH", { action: "updateDetails", fields: { contact_number: "09175550199" } }), withId(kyla))
    await nowSays("Kyla Evangelista", { number: "09175550199", discipler: "Hannah Pascual", leader: "Bea Santiago" })
    await changePerson(request("PATCH", { action: "updateDetails", fields: { last_name: "Pascual-Reyes" } }), withId(await id("Hannah")))
    await nowSays("Kyla Evangelista", { discipler: "Hannah Pascual-Reyes" })
    await changePerson(request("PATCH", { action: "updateDetails", fields: { last_name: "Pascual" } }), withId(await id("Hannah")))
    await nowSays("Kyla Evangelista", { discipler: "Hannah Pascual" })
  })

  it("keeps who they walk with when they send the retreat's form once more", async () => {
    const [{ id: camp }] = await app.sql<{ id: string }>("insert into events (name, event_date, registration_mode) values ('Camp', current_date + 30, 'retreat') returning id")
    const clientId = randomUUID()
    const sign = async (contact_number: string) =>
      expect(
        (
          await signUpForRetreat(
            request("POST", {
              eventId: camp,
              clientId,
              member: { first_name: "Tonton", last_name: "Mabini", contact_number },
              retreat: { birthdate: "2006-05-01", category: "youth" },
              privacyConsent: true,
            }),
          )
        ).status,
      ).toBe(200)
    await sign("09175550171")
    await vi.waitFor(() => expect(row("Tonton Mabini")).toMatchObject({ number: "09175550171", discipler: "" }))
    await give("Hannah", "Tonton")
    await nowSays("Tonton Mabini", { discipler: "Hannah Pascual" })
    await sign("09175550172")
    await nowSays("Tonton Mabini", { number: "09175550172" })
    expect(row("Tonton Mabini").discipler).toBe("Hannah Pascual")
    await app.sql("delete from members where first_name = 'Tonton'")
    await app.sql("delete from events where id = $1", [camp])
  })

  it("hears it when a typed name turns out to be nobody", async () => {
    await app.sql("update members set discipler_name = 'mama ko' where first_name = 'Rica'")
    await copyEverything()
    expect(row("Rica Baluyot").discipler).toBe("mama ko")
    await retype(request("PATCH", { names: [{ memberId: await id("Rica"), box: "discipler", name: "mama ko" }], there: false }))
    await nowSays("Rica Baluyot", { discipler: "" })
  })

  it("forgets someone who is deleted in every row that had their name, before it says so", async () => {
    const named = () => google.see("Members").filter((line) => line.includes("Hannah Pascual"))
    expect(named().length).toBeGreaterThan(3)
    expect((await reply(await deletePerson(request("DELETE"), withId(await id("Hannah"))))).body).toEqual({ ok: true, sheet: "removed" })
    expect(named()).toEqual([])
    expect(row("Kyla Evangelista").leader).toBe("Bea Santiago")
  })

  it("says that something is left when the others' rows couldn't be written", async () => {
    google.refuseWhen((call) => call.includes("values:batchUpdate"))
    vi.spyOn(console, "error").mockImplementation(() => {})
    expect((await reply(await deletePerson(request("DELETE"), withId(await id("Joshua"))))).body).toEqual({ ok: true, sheet: "left" })
    vi.mocked(console.error).mockRestore()
  })
})

describe("a check-in", () => {
  const app = startApp()
  const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
  beforeEach(begin)
  afterEach(() => void vi.restoreAllMocks())

  it("is as light as it was: one line, and nobody asks who walks with whom", async () => {
    const asked = vi.spyOn(globalThis, "fetch")
    const walks = () => asked.mock.calls.filter(([url]) => /\/(?:disciples|lifelines|lifeline_people)\b/.test(String(url)))
    google.sent.length = 0
    await checkIn(request("POST", { eventId: app.todayEventId, memberId: await id("Kyla") }))
    await vi.waitFor(() => expect(google.see("Attendance").at(-1)).toContain("Kyla Evangelista"))
    expect(google.sent).toEqual(["GET", "POST /values/'Attendance'!A:D:append"])
    expect(walks()).toEqual([])
    // Nor for a new face, whom nobody can have connected to anyone yet.
    await newFace(request("POST", { eventId: app.todayEventId, clientId: randomUUID(), member: { first_name: "Totoy", last_name: "Bagong" } }))
    await vi.waitFor(() => expect(google.see("Attendance").at(-1)).toContain("Totoy Bagong"))
    expect(google.see("Members").at(-1)).toContain("Totoy Bagong")
    expect(walks()).toEqual([])
  })
})

describe("the log", () => {
  startApp()
  beforeEach(begin)
  afterEach(() => void vi.restoreAllMocks())

  it("says that Google refused, without a word of what was in the rows", async () => {
    const said: string[] = []
    vi.spyOn(console, "error").mockImplementation((...words) => void said.push(words.map((one) => inspect(one, { depth: 9 })).join(" ")))
    google.refuseWhen((call) => call.startsWith("PUT") || call.includes("append"))
    expect((await copyEverything()).status).toBe(502)
    expect(said.join()).toMatch(/Google said: no to PUT/)
    for (const line of google.see("Members").slice(1, 5)) expect(said.join()).not.toContain(line.split("|")[2])
  })
})

describe("before that update has run", () => {
  startApp({ skip: ["20261226"] })
  beforeEach(begin)

  it("has what people typed, as always, and still no hopes", async () => {
    expect(google.see("Members").length).toBeGreaterThan(30)
    expect(row("Kyla Evangelista").discipler).toMatch(/Villanueva|Marasigan|Santiago/)
    expect(row("Bea Santiago").hopes).toBe("")
  })
})
