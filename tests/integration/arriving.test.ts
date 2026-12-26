import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as recap } from "@/app/api/admin/events/[id]/recap/route"
import { GET as followUps } from "@/app/api/admin/follow-ups/route"
import { POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as register } from "@/app/api/attend/register/route"

/**
 * "You're in" has to be true. Whichever way someone comes in, the list has them,
 * once, and whoever fills in a card is told what happened to it.
 */

const app = startApp()
const today = manilaDay()
const id = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const rowFor = async (memberId: string, eventId = app.todayEventId) =>
  (await app.sql("select status, attended_at, guardian_name, guardian_contact, birthdate::text from attendance where member_id = $1 and event_id = $2", [memberId, eventId]))[0]
const called = (last: string) => app.sql<{ id: string; first_name: string }>("select * from members where last_name = $1 order by first_name", [last])

const card = (member: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  eventId: app.todayEventId,
  clientId: randomUUID(),
  member: { birthdate: "2001-05-05", ...member },
  privacyConsent: true,
  guardianConsent: true,
  ...over,
})
const send = async (body: unknown) => reply(await register(request("POST", body)))

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("someone who said they're coming", () => {
  const saySo = (memberId: string) =>
    app.sql("insert into attendance (member_id, event_id, status) values ($1, $2, 'registered')", [memberId, app.todayEventId])

  it("is marked as here when they check in", async () => {
    const memberId = await id("grace.atienza@example.com")
    await saySo(memberId)
    const { body } = await reply(await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] })))
    expect(body.passes[0].already).toBe(false)
    expect(await rowFor(memberId)).toMatchObject({ status: "attended", attended_at: expect.any(Date) })
  })

  it("is marked as here when they tap I'm new here instead", async () => {
    const memberId = await id("kyla.evangelista@example.com")
    const [mine] = await app.sql("select first_name, last_name, contact_number, birthdate::text from members where id = $1", [memberId])
    await saySo(memberId)
    const { body } = await send(card(mine))
    expect(body).toMatchObject({ known: true, passes: [{ memberId, already: false, firstTime: false }] })
    expect(await rowFor(memberId)).toMatchObject({ status: "attended", attended_at: expect.any(Date) })
  })
})

describe("a card whose reply got lost", () => {
  it("makes one person, and keeps what they corrected before trying again", async () => {
    const first = card({ first_name: "Denver", last_name: "Lostreply", birthdate: "2012-04-04", emergency_contact_name: "Lorna", emergency_contact_number: "0918 700 1111" })
    await send(first)
    const { body } = await send({ ...first, member: { ...first.member, emergency_contact_number: "0918 700 2222" } })
    expect(body).toMatchObject({ known: false, passes: [{ firstName: "Denver", firstTime: true, already: false }] })
    const people = await called("Lostreply")
    expect(people).toHaveLength(1)
    expect(people[0]).toMatchObject({ emergency_contact_number: "0918 700 2222" })
  })

  it("doesn't give the next person on that phone the first one's pass", async () => {
    const ana = card({ first_name: "Ana", last_name: "Handover", contact_number: "0917 300 0001" })
    await send(ana)
    const ben = { ...ana, member: { first_name: "Ben", last_name: "Handover", birthdate: "2003-03-03", contact_number: "0917 300 0002" } }
    expect((await send(ben)).body.passes[0]).toMatchObject({ firstName: "Ben", firstTime: true })
    // And if Ben's reply gets lost as well.
    expect((await send(ben)).body.passes[0]).toMatchObject({ firstName: "Ben", firstTime: true })
    expect((await called("Handover")).map((one) => one.first_name)).toEqual(["Ana", "Ben"])
  })

  it("doesn't let a friend with the same first name write over it", async () => {
    const mark = card({ first_name: "Mark", last_name: "Overone", birthdate: "2004-01-02", contact_number: "0917 680 0001" })
    const first = (await send(mark)).body.passes[0]
    const friend = { ...mark, member: { first_name: "Mark", last_name: "Overtwo", birthdate: "2005-06-07", contact_number: "0917 680 0002" } }
    const second = (await send(friend)).body.passes[0]
    expect(second).toMatchObject({ firstTime: true, lastInitial: "O." })
    expect(second.memberId).not.toBe(first.memberId)
    // Both replies lost again, and still two people.
    expect((await send(friend)).body.passes[0].memberId).toBe(second.memberId)
    expect((await send(mark)).body.passes[0].memberId).toBe(first.memberId)
    expect(await called("Overone")).toMatchObject([{ contact_number: "0917 680 0001" }])
    expect(await called("Overtwo")).toMatchObject([{ contact_number: "0917 680 0002" }])
  })

  it("with an email, isn't mistaken for somebody we've known for years", async () => {
    const mika = card({ first_name: "Mika", last_name: "Again", contact_number: "0917 300 0003" }, { email: "mika.again@example.com" })
    await send(mika)
    expect((await send(mika)).body).toMatchObject({ known: false, passes: [{ firstTime: true }] })
    expect(await called("Again")).toHaveLength(1)
  })
})

describe("two people who share a first name and a phone", () => {
  it("are two people: cousins on their grandmother's number", async () => {
    const lola = { contact_number: "0917 700 0001", emergency_contact_name: "Lola", emergency_contact_number: "0917 700 0001" }
    const one = await send(card({ first_name: "Angel", last_name: "Cousinone", birthdate: "2010-03-04", ...lola }))
    const other = await send(card({ first_name: "Angel", last_name: "Cousintwo", birthdate: "2012-08-09", ...lola }))
    expect(other.body).toMatchObject({ known: false, passes: [{ firstTime: true }] })
    expect(other.body.passes[0].memberId).not.toBe(one.body.passes[0].memberId)
  })

  it("aren't checked in as each other by a family email either", async () => {
    const email = "the.marks@example.com"
    await send(card({ first_name: "Mark", last_name: "Emailone", birthdate: "2000-03-04", contact_number: "0917 700 0006" }, { email }))
    const other = await send(card({ first_name: "Mark", last_name: "Emailtwo", birthdate: "2004-08-09", contact_number: "0917 700 0007" }, { email }))
    expect(other).toMatchObject({ status: 409, body: { field: "email" } })
  })
})

describe("somebody already on file who fills in the card", () => {
  it("is told so, and a parent's number they gave isn't lost", async () => {
    const [{ id: memberId }] = await app.sql<{ id: string }>(
      `insert into members (email, first_name, last_name, contact_number, privacy_consent_at, created_at)
       values ('rhea.old@example.com', 'Rhea', 'Imported', '0917 900 0001', null, '2026-04-02') returning id`,
    )
    const { body } = await send(
      card({ first_name: "Rhea", last_name: "Imported", birthdate: "2012-03-02", contact_number: "09179000001", emergency_contact_name: "Lorna", emergency_contact_number: "0918 900 0002" }),
    )
    expect(body).toMatchObject({ known: true, passes: [{ memberId, firstTime: false }] })
    expect(await rowFor(memberId)).toMatchObject({ guardian_name: "Lorna", guardian_contact: "0918 900 0002", birthdate: "2012-03-02" })
    // The record itself only gains the date they agreed. A birthday there opens their page.
    const [member] = await app.sql("select birthdate, emergency_contact_number, privacy_consent_at from members where id = $1", [memberId])
    expect(member).toMatchObject({ birthdate: null, emergency_contact_number: null, privacy_consent_at: expect.any(Date) })

    await login(request("POST", { email: "core@example.com", pin: "1357" }))
    const before = (await reply(await recap(request("GET"), withId(app.todayEventId)))).body
    await app.sql("update attendance set guardian_contact = null where member_id = $1", [memberId])
    const after = (await reply(await recap(request("GET"), withId(app.todayEventId)))).body
    expect(after.noGuardian).toBe(before.noGuardian + 1)
  })

  it("is only told to type what will really find them next time", async () => {
    const sofia = { first_name: "Sofia", last_name: "Findable", birthdate: "2004-09-23", contact_number: "0917 555 7001" }
    const email = "sofia.findable@example.com"
    await send(card(sofia, { email }))
    await app.sql("update members set created_at = '2026-05-01', updated_at = '2026-05-02', emergency_contact_number = '0918 555 7002' where email = $1", [email])
    const told = async (number: string, over = {}, parent = "") =>
      (await send(card({ ...sofia, contact_number: number, emergency_contact_number: parent }, over))).body
    expect(await told("+63 917 555 7001")).toMatchObject({ known: true, findBy: "number" })
    // A new number isn't kept, so it won't find her.
    expect(await told("0999 123 0001")).toMatchObject({ known: true, findBy: null })
    expect(await told("0999 123 0001", { email })).toMatchObject({ known: true, findBy: "email" })
    expect(await told("", {}, "0918 555 7002")).toMatchObject({ known: true, findBy: "guardian" })
    expect(await called("Findable")).toMatchObject([{ contact_number: "0917 555 7001" }])
  })

  it("is the same child next month, with only a parent's number to go by", async () => {
    const totoy = { first_name: "Totoy", last_name: "Nophone", birthdate: "2014-03-02", emergency_contact_name: "Liza", emergency_contact_number: "0918 222 3333" }
    const first = (await send(card(totoy))).body.passes[0]
    await app.sql("delete from attendance where member_id = $1", [first.memberId])
    expect((await send(card({ ...totoy, emergency_contact_number: "+63 918 222 3333" }))).body.passes[0].memberId).toBe(first.memberId)
    // His sister has the same mother.
    const sister = (await send(card({ ...totoy, first_name: "Mika", birthdate: "2012-09-09" }))).body.passes[0]
    expect(sister).toMatchObject({ firstName: "Mika", firstTime: true })
    expect(await called("Nophone")).toHaveLength(2)
  })

  it("is only told it's their first time when it is", async () => {
    const memberId = await id("noel.batungbakal@example.com")
    const { body } = await reply(await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] })))
    expect(body.passes[0]).toMatchObject({ firstName: "Noel", firstTime: false })
  })
})

describe("a number with a digit missing", () => {
  it("is caught while they're still there to fix it", async () => {
    const { status, body } = await send(
      card({ first_name: "Pia", last_name: "Digits", birthdate: "2012-03-02", emergency_contact_name: "Lorna", emergency_contact_number: "0918 444 555" }),
    )
    expect(status).toBe(400)
    expect(body.error).toMatch(/has 10 digits/)
    expect(await called("Digits")).toHaveLength(0)
  })
})

describe("someone whose first event is a retreat they signed up for", () => {
  it("is new there, so somebody says hello", async () => {
    const day = addDays(today, -10)
    const [{ id: retreat }] = await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode) values ('Past Retreat', $1, 'retreat') returning id",
      [day],
    )
    const signedUp = `${addDays(day, -20)}T04:00:00Z`
    const [{ id: lea }] = await app.sql<{ id: string }>(
      "insert into members (email, first_name, last_name, birthdate, created_at, privacy_consent_at) values ('lea@example.com', 'Lea', 'Newcomer', '2009-01-01', $1, $1) returning id",
      [signedUp],
    )
    await app.sql(
      "insert into attendance (member_id, event_id, status, checked_in_at, attended_at, guardian_name, guardian_contact) values ($1, $2, 'attended', $3, $4, 'Nora', '0917 333 4444')",
      [lea, retreat, signedUp, `${day}T01:00:00Z`],
    )
    await login(request("POST", { email: "core@example.com", pin: "1357" }))
    const { body } = await reply(await recap(request("GET"), withId(retreat)))
    expect(body.firstTimers.map((one: { firstName: string }) => one.firstName)).toEqual(["Lea"])
    expect(body.noGuardian).toBe(0)
    const { firstTimers } = (await reply(await followUps())).body
    expect(firstTimers.map((one: { firstName: string }) => one.firstName)).toContain("Lea")
  })
})
