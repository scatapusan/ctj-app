import { randomUUID } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DoorPerson, DoorRefresh } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as undo, GET as door, POST as mark } from "@/app/api/admin/checkin/route"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { POST as closeDoor } from "@/app/api/admin/events/[id]/door/route"

/** The door list has to be true: who came, when, and nothing it was never told. */

const app = startApp()
const today = manilaDay()

const id = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const eventOn = async (day: string, mode: "checkin" | "retreat" = "checkin") =>
  (
    await app.sql<{ id: string }>("insert into events (name, event_date, start_time, registration_mode) values ($1, $2, '15:00', $3) returning id", [
      `${mode} on ${day}`,
      day,
      mode,
    ])
  )[0].id
const rowOf = async (memberId: string, eventId: string) =>
  (await app.sql("select * from attendance where member_id = $1 and event_id = $2", [memberId, eventId]))[0]
const signUp = (memberId: string, eventId: string, guardian: string | null = null) =>
  app.sql("insert into attendance (member_id, event_id, status, checked_in_at, guardian_contact) values ($1, $2, 'registered', now() - interval '40 days', $3)", [
    memberId,
    eventId,
    guardian,
  ])

const fullList = async (eventId: string) =>
  (await reply(await door(request("GET", undefined, { url: `/?eventId=${eventId}` })))).body as { people: DoorPerson[]; event: { registered: number } }
const refresh = async (eventId: string) => (await reply(await door(request("GET", undefined, { url: `/?eventId=${eventId}&light=1` })))).body as DoorRefresh
const tapIn = async (body: Record<string, unknown>) => reply(await mark(request("POST", body)))
const takeBack = async (attendanceId: string) => reply(await undo(request("DELETE", undefined, { url: `/?attendanceId=${attendanceId}` })))

/** The next question to the database that fits gets no proper answer, as when it's too busy. */
function failOnce(method: string, about: RegExp) {
  const ask = globalThis.fetch
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation((input, init) => {
    if ((init?.method ?? "GET") !== method || !about.test(decodeURIComponent(String(input)))) return ask(input, init)
    spy.mockRestore()
    return Promise.resolve(Response.json({ code: "57014", message: "canceling statement due to statement timeout" }, { status: 500 }))
  })
}

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
})
afterEach(() => void vi.restoreAllMocks())

describe("after a fellowship is over", () => {
  it("nobody is told who said they were coming and didn't make it", async () => {
    const event = await eventOn(addDays(today, -28))
    const [came, changedTheirMind] = [await id("hannah.pascual@example.com"), await id("kyla.evangelista@example.com")]
    await signUp(changedTheirMind, event)
    await tapIn({ eventId: event, memberId: came })

    const { people, event: shown } = await fullList(event)
    expect(shown.registered).toBe(0)
    expect(people.find((one) => one.memberId === changedTheirMind)).toMatchObject({ state: "none", attendanceId: null })
    expect((await refresh(event)).marks.map(({ memberId }) => memberId)).toEqual([came])
  })

  it("not by an undo either", async () => {
    const event = await eventOn(addDays(today, -28))
    const memberId = await id("kyla.evangelista@example.com")
    await signUp(memberId, event)
    const { body } = await tapIn({ eventId: event, memberId })
    expect((await takeBack(body.attendanceId)).body).toEqual({ ok: true, state: "none" })
    expect((await refresh(event)).marks).toEqual([])
  })

  it("but a retreat's sign-ups stay, and so do those for a fellowship still to come", async () => {
    const memberId = await id("kyla.evangelista@example.com")
    for (const event of [await eventOn(addDays(today, -28), "retreat"), await eventOn(addDays(today, 5))]) {
      await signUp(memberId, event)
      expect((await fullList(event)).people.find((one) => one.memberId === memberId)).toMatchObject({ state: "registered" })
      expect((await refresh(event)).marks).toMatchObject([{ memberId, state: "registered", attendedAt: null }])
    }
  })
})

describe("every refresh", () => {
  it("says whether another leader has closed the door, and what time it really is", async () => {
    const event = await eventOn(today)
    expect(await refresh(event)).toMatchObject({ headcount: null, doorClosedAt: null, doorClosedBy: null })
    await closeDoor(request("POST", { headcount: 7 }), withId(event))
    const { headcount, doorClosedAt, doorClosedBy, now } = await refresh(event)
    expect({ headcount, doorClosedBy }).toEqual({ headcount: 7, doorClosedBy: "Paolo" })
    for (const moment of [doorClosedAt!, now]) expect(Math.abs(Date.parse(moment) - Date.now())).toBeLessThan(5000)
  })

  it("doesn't pass off an event that's gone, or a database that's busy, as an empty list", async () => {
    expect((await door(request("GET", undefined, { url: `/?eventId=${randomUUID()}&light=1` }))).status).toBe(404)
    for (const table of [/\/events\?/, /\/attendance\?/]) {
      failOnce("GET", table)
      expect((await door(request("GET", undefined, { url: `/?eventId=${app.todayEventId}&light=1` }))).status).toBe(500)
    }
  })
})

describe("a mark", () => {
  it("keeps the time it was tapped, even when it only got through the next morning", async () => {
    const yesterday = addDays(today, -1)
    const event = await eventOn(yesterday)
    const memberId = await id("hannah.pascual@example.com")
    const tapped = `${yesterday}T10:59:58.123Z` // just before 7 in the evening
    expect((await tapIn({ eventId: event, memberId, tappedAt: tapped })).body.attendedAt).toBe(tapped)
    expect((await rowOf(memberId, event)).attended_at.toISOString()).toBe(tapped)
  })

  it("isn't reported as saved when the database didn't say so", async () => {
    const event = await eventOn(today)
    const memberId = await id("kyla.evangelista@example.com")
    await signUp(memberId, event)
    failOnce("PATCH", /\/attendance\?/)
    expect(await tapIn({ eventId: event, memberId })).toEqual({ status: 500, body: { error: "Couldn't save that. Please try again." } })
    expect(await rowOf(memberId, event)).toMatchObject({ status: "registered", attended_at: null })
    expect((await tapIn({ eventId: event, memberId })).body).toMatchObject({ ok: true, already: false })
  })

  it("can't put someone on a retreat's list who never answered its questions", async () => {
    const retreat = await eventOn(addDays(today, 3), "retreat")
    const memberId = await id("hannah.pascual@example.com")
    const { status, body } = await tapIn({ eventId: retreat, memberId })
    expect(status).toBe(409)
    expect(body.error).toMatch(/Use Walk-in/)
    expect(await rowOf(memberId, retreat)).toBeUndefined()
    await signUp(memberId, retreat)
    expect((await tapIn({ eventId: retreat, memberId })).body).toMatchObject({ already: false })
    expect((await tapIn({ eventId: retreat, memberId })).body).toMatchObject({ already: true })
  })

  it("says so when the person or the event has been deleted", async () => {
    const memberId = await id("hannah.pascual@example.com")
    expect(await tapIn({ eventId: app.todayEventId, memberId: randomUUID() })).toEqual({ status: 404, body: { error: "That person is no longer on file." } })
    expect(await tapIn({ eventId: randomUUID(), memberId })).toEqual({ status: 404, body: { error: "That event no longer exists." } })
    expect(await tapIn({ attendanceId: randomUUID() })).toEqual({ status: 404, body: { error: "That sign-up is no longer there." } })
  })
})

describe("an undo while the database is busy", () => {
  it("never throws away a retreat walk-in's answers", async () => {
    const retreat = await eventOn(today, "retreat")
    const memberId = await id("kyla.evangelista@example.com")
    const [{ id: attendanceId }] = await app.sql<{ id: string }>(
      "insert into attendance (member_id, event_id, status, checked_in_at, attended_at, guardian_contact, baby_photo_url) values ($1, $2, 'attended', now(), now(), '0917 000 2222', 'baby-1.jpg') returning id",
      [memberId, retreat],
    )
    failOnce("GET", /\/events\?/)
    expect(await takeBack(attendanceId)).toEqual({ status: 500, body: { error: "Couldn't undo that. Please try again." } })
    expect(await rowOf(memberId, retreat)).toMatchObject({ status: "attended", guardian_contact: "0917 000 2222" })

    expect((await takeBack(attendanceId)).body).toEqual({ ok: true, state: "registered" })
    expect(await rowOf(memberId, retreat)).toMatchObject({ status: "registered", guardian_contact: "0917 000 2222", baby_photo_url: "baby-1.jpg" })
  })
})

describe("a new face at the door", () => {
  const face = (first_name: string, last_name: string, more: Record<string, unknown> = {}) => ({
    eventId: app.todayEventId,
    clientId: randomUUID(),
    member: { first_name, last_name },
    ...more,
  })
  const add = async (body: unknown) => reply(await newFace(request("POST", body)))
  const called = (last: string) => app.sql("select * from members where last_name = $1", [last])

  it("isn't written down as having agreed to anything: nobody has asked them", async () => {
    expect((await add(face("Totoy", "Notasked"))).status).toBe(200)
    expect(await called("Notasked")).toMatchObject([{ is_guest: true, privacy_consent_at: null }])
  })

  it("added to last month's list, came last month", async () => {
    const day = addDays(today, -28)
    const event = await eventOn(day)
    const { body } = await add(face("Late", "Comer", { eventId: event }))
    const then = `${day}T07:00:00.000Z` // three in the afternoon, when it started
    expect(new Date(body.attendedAt).toISOString()).toBe(then)
    const row = await rowOf(body.memberId, event)
    expect([row.checked_in_at.toISOString(), row.attended_at.toISOString()]).toEqual([then, then])
  })

  it("sent twice at the same moment is one person, and both answers say who", async () => {
    for (const letter of "abcdef") {
      const form = face("Race", `Tester${letter}`)
      const [one, other] = await Promise.all([add(form), add(form)])
      expect(one.body).toMatchObject({ ok: true, memberId: expect.any(String), attendanceId: expect.any(String) })
      expect(other.body).toMatchObject({ memberId: one.body.memberId, attendanceId: one.body.attendanceId })
      expect(Date.parse(other.body.attendedAt)).toBe(Date.parse(one.body.attendedAt))
      expect(await called(`Tester${letter}`)).toHaveLength(1)
    }
  })

  it("sent again keeps what was corrected in between, and checks them in again if they were taken out", async () => {
    const form = face("Denvr", "Typo")
    const first = await add(form)
    await takeBack(first.body.attendanceId)
    const second = await add({ ...form, member: { first_name: "Denver", last_name: "Typo" } })
    expect(second.body.memberId).toBe(first.body.memberId)
    expect(await called("Typo")).toMatchObject([{ first_name: "Denver", privacy_consent_at: null }])
    expect(await rowOf(second.body.memberId, app.todayEventId)).toMatchObject({ id: second.body.attendanceId, status: "attended" })
  })

  it("is asked about under the name people use, not only the one on file", async () => {
    for (const [first, last, onFile] of [
      ["Josh", "Magno", "Joshua Magno"],
      ["Tricia", "Delrosario", "Tricia Del Rosario"],
    ]) {
      const { status, body } = await add(face(first, last))
      expect(status, first).toBe(409)
      expect(body.people.map((one: { name: string }) => one.name)).toContain(onFile)
    }
  })

  it("isn't sent away because the database was busy", async () => {
    const form = face("Pat", "Patient")
    failOnce("GET", /\/events\?/)
    expect(await add(form)).toEqual({ status: 500, body: { error: "Couldn't save that. Please try again." } })
    expect((await add(form)).status).toBe(200)
  })
})
