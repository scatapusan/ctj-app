import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { PATCH as changeLifeline } from "@/app/api/admin/lifelines/[id]/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as takeBack } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { POST as someoneNew } from "@/app/api/admin/members/route"

const app = startApp()
const today = manilaDay()
const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const everything = async () => (await reply(await disciples())).body as DisciplesResponse
const lifelineCalled = async (name: string) => (await everything()).lifelines.find((one) => one.name === name)!
const inIt = async (name: string) => new Map((await lifelineCalled(name)).people.map(({ memberId, role }) => [memberId, role]))

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await asCore()
})

describe("someone new at a Lifeline", () => {
  const send = async (body: object) => reply(await someoneNew(request("POST", body)))

  it("goes on file as a guest and into the Lifeline, once, however often it's sent", async () => {
    const { id: lifelineId } = await lifelineCalled("Concepcion Lifeline")
    const form = { lifelineId, clientId: newId(), member: { first_name: " Dodong ", last_name: "Salazar", contact_number: "0917 555 0901" } }
    const first = await send(form)
    expect(first).toMatchObject({ status: 200, body: { ok: true } })
    // The reply got lost, and they've fixed a letter since.
    expect((await send({ ...form, member: { ...form.member, last_name: "Zalazar" } })).body.memberId).toBe(first.body.memberId)

    const rows = await app.sql("select first_name, last_name, is_guest, privacy_consent_at, pin from members where last_name in ('Salazar', 'Zalazar')")
    expect(rows).toEqual([{ first_name: "Dodong", last_name: "Zalazar", is_guest: true, privacy_consent_at: null, pin: "1234" }])
    expect((await inIt("Concepcion Lifeline")).get(first.body.memberId)).toBe("member")
    // Newest on file first: they're the ones who drift away.
    expect((await everything()).people[0]).toMatchObject({ firstName: "Dodong", guest: true, minor: true, lastSeen: null })
    await app.sql("delete from members where id = $1", [first.body.memberId])
  })

  it("asks when they may be on file already, and takes no for an answer", async () => {
    const { id: lifelineId } = await lifelineCalled("Concepcion Lifeline")
    const form = { lifelineId, clientId: newId(), member: { first_name: "Bianca", last_name: "Soriano" } }
    const asked = await send(form)
    expect(asked).toMatchObject({ status: 409, body: { code: "MAYBE_SAME", people: [{ memberId: await id("Bianca"), name: "Bianca Soriano", nickname: "Bibi" }] } })
    expect(await app.sql("select 1 from members where last_name = 'Soriano'")).toHaveLength(1)
    const sure = await send({ ...form, sure: true })
    expect(sure.status).toBe(200)
    expect(sure.body.memberId).not.toBe(await id("Bianca"))
    await app.sql("delete from members where id = $1", [sure.body.memberId])
  })

  it("wants a whole name, a number that can be called, and a Lifeline that's there", async () => {
    const { id: lifelineId } = await lifelineCalled("Concepcion Lifeline")
    const clientId = newId()
    expect((await send({ lifelineId, clientId, member: { first_name: "Dodong" } })).body.error).toBe("First and last name, please.")
    expect((await send({ lifelineId, clientId, member: { first_name: "D", last_name: "S", contact_number: "0917" } })).status).toBe(400)
    expect((await send({ lifelineId: newId(), clientId, member: { first_name: "D", last_name: "S" } })).status).toBe(404)
    expect((await send({ clientId, member: { first_name: "D", last_name: "S" } })).status).toBe(400)
    expect(await app.sql("select 1 from members where last_name = 'S'")).toHaveLength(0)
  })
})

describe("who's in a Lifeline", () => {
  it("keeps what another leader did in the meantime", async () => {
    const { id: lifelineId } = await lifelineCalled("Parang Lifeline")
    const before = await inIt("Parang Lifeline")
    const [marco, ezekiel, alyssa] = [await id("Marco"), await id("Ezekiel"), await id("Alyssa")]
    const change = async (body: object) => (await changeLifeline(request("PATCH", body), withId(lifelineId))).status
    // Both had it open. Neither saw the other's.
    expect(await change({ join: [{ memberId: marco, role: "member" }] })).toBe(200)
    expect(await change({ join: [{ memberId: ezekiel, role: "co_leader" }], leave: [alyssa] })).toBe(200)
    const after = await inIt("Parang Lifeline")
    expect(after.get(marco)).toBe("member")
    expect(after.get(ezekiel)).toBe("co_leader")
    expect(after.has(alyssa)).toBe(false)
    expect(after.size).toBe(before.size + 1)

    expect(await change({ join: [{ memberId: marco, role: "king" }] })).toBe(400)
    expect(await change({ leave: ["everyone"] })).toBe(400)
    expect(await change({ join: [], leave: [] })).toBe(400)
    expect(await change({ join: [{ memberId: newId(), role: "member" }] })).toBe(409)
    await change({ join: [{ memberId: alyssa, role: "member" }], leave: [marco, ezekiel] })
    expect(await inIt("Parang Lifeline")).toEqual(before)
  })
})

describe("one evening", () => {
  it("is one meeting, even when two leaders type it in", async () => {
    const { id: lifelineId, people } = await lifelineCalled("Concepcion Lifeline")
    const there = people.map((one) => one.memberId)
    const meeting = { id: newId(), day: today, lifelineId, people: there }
    expect((await weMet(request("POST", meeting))).status).toBe(200)
    clearCookies()
    await asAdmin()
    const second = await reply(await weMet(request("POST", { ...meeting, id: newId() })))
    expect(second).toMatchObject({ status: 409, body: { error: expect.stringMatching(/already recorded that day/) } })
    // The day before is another evening, and the first one can still be put right.
    const other = newId()
    expect((await weMet(request("POST", { ...meeting, id: other, day: addDays(today, -1) }))).status).toBe(200)
    expect((await weMet(request("POST", { ...meeting, people: there.slice(0, 3) }))).status).toBe(200)
    const { met } = await lifelineCalled("Concepcion Lifeline")
    expect(met.filter((one) => one.day === today)).toMatchObject([{ id: meeting.id, recordedBy: await id("Paolo") }])
    expect(met.find((one) => one.day === today)!.people).toHaveLength(3)
    for (const one of [meeting.id, other]) await takeBack(request("DELETE"), withId(one))
  })

  it("is one meeting when they both tap Save in the same second, too", async () => {
    const { id: lifelineId, people } = await lifelineCalled("Concepcion Lifeline")
    const meetings = Array.from({ length: 5 }, () => ({ id: newId(), day: today, lifelineId, people: people.map((one) => one.memberId) }))
    const replies = await Promise.all(meetings.map(async (meeting) => (await weMet(request("POST", meeting))).status))
    expect(replies.sort()).toEqual([200, 409, 409, 409, 409])
    const tonight = (await lifelineCalled("Concepcion Lifeline")).met.filter((one) => one.day === today)
    expect(tonight).toHaveLength(1)
    // One on one isn't an evening: two people can both have met with someone today.
    const [joshua] = [await id("Joshua")]
    const alone = Array.from({ length: 2 }, () => ({ id: newId(), day: today, people: [joshua] }))
    for (const one of alone) expect((await weMet(request("POST", one))).status).toBe(200)
    for (const one of [tonight[0], ...alone]) await takeBack(request("DELETE"), withId(one.id))
  })
})

it("tells one on one apart from a Lifeline, which is every week", async () => {
  const joshua = (await everything()).people.find((one) => one.firstName === "Joshua")!
  expect(joshua.lastMet!.lifelineId).toBeTruthy()
  expect(joshua.lastOneOnOne).toMatchObject({ lifelineId: null, ledBy: await id("Paolo"), people: [joshua.memberId] })
  expect(joshua.lastOneOnOne!.day < joshua.lastMet!.day).toBe(true)
})
