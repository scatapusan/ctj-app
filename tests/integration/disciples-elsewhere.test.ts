import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse, FollowUpsResponse, HomeResponse, PersonDetail } from "@/lib/api-types"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { DELETE as untap, GET as followUps, POST as followUp } from "@/app/api/admin/follow-ups/route"
import { GET as home } from "@/app/api/admin/home/route"
import { PATCH as changeLifeline } from "@/app/api/admin/lifelines/[id]/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as takeBack } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"

const app = startApp()
const today = manilaDay()
const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
const everything = async () => (await reply(await disciples())).body as DisciplesResponse
const concepcion = async () => (await everything()).lifelines.find((one) => one.name === "Concepcion Lifeline")!

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
})

describe("a follow-up that ends with someone to walk with", () => {
  const list = async () => (await reply(await followUps())).body as FollowUpsResponse
  const waiting = async () => ((await reply(await home())).body as HomeResponse).followUps.waiting

  it("is remembered as that, counts as reached, and says who did it", async () => {
    const jomar = (await list()).firstTimers.find((one) => one.firstName === "Jomar")!
    const before = await waiting()
    for (const action of ["disciples", "lifeline"]) {
      expect((await followUp(request("POST", { memberId: jomar.memberId, action }))).status).toBe(200)
      expect((await list()).firstTimers.find((one) => one.memberId === jomar.memberId)!.latest).toMatchObject({ action, by: "You" })
      expect(await waiting()).toBe(before - 1)
    }
    const { followUps: seen } = (await reply(await person(request("GET"), withId(jomar.memberId)))).body as PersonDetail
    expect(seen.map(({ action, by }) => [action, by])).toEqual([["lifeline", "Paolo"], ["disciples", "Paolo"]])
    // The database still refuses what nobody has a button for.
    await expect(app.sql("insert into follow_ups (member_id, leader_name, action) values ($1, 'Paolo', 'whatever')", [jomar.memberId])).rejects.toThrow(/follow_ups_action_check/)
    await app.sql("delete from follow_ups where member_id = $1", [jomar.memberId])
  })

  it("goes back to what it was when it's taken back: nobody, or whoever had them", async () => {
    const [bibi, paolos] = [await id("Bianca"), newId()]
    const latest = async () => (await list()).firstTimers.find((one) => one.memberId === bibi)!.latest
    await app.sql("delete from follow_ups where member_id = $1", [bibi])
    const before = await waiting()
    await followUp(request("POST", { id: paolos, memberId: bibi, action: "disciples" }))
    expect(await latest()).toMatchObject({ action: "disciples", by: "You" })
    // Twice, for a reply that got lost.
    for (let i = 0; i < 2; i++) expect((await untap(request("DELETE", { id: paolos }))).status).toBe(200)
    expect(await latest()).toBeNull()
    expect(await waiting()).toBe(before)

    await followUp(request("POST", { id: paolos, memberId: bibi, action: "claimed" }))
    clearCookies()
    await login(request("POST", { email: "admin@example.com", pin: "2468" }))
    const andreas = newId()
    await followUp(request("POST", { id: andreas, memberId: bibi, action: "lifeline" }))
    expect(await latest()).toMatchObject({ action: "lifeline", by: "You" })
    await untap(request("DELETE", { id: andreas }))
    expect(await latest()).toMatchObject({ action: "claimed", by: "Paolo" })
    // What another leader tapped isn't hers to take back.
    await untap(request("DELETE", { id: paolos }))
    expect(await latest()).toMatchObject({ action: "claimed", by: "Paolo" })
    expect((await untap(request("DELETE", { id: "x" }))).status).toBe(400)
    clearCookies()
    expect((await untap(request("DELETE", { id: paolos }))).status).toBe(403)
    await app.sql("delete from follow_ups where member_id = $1", [bibi])
  })
})

describe("home", () => {
  const tonight = async () => ((await reply(await home())).body as HomeResponse).lifelinesToday

  it("knows whether tonight's Lifeline has been recorded, and which lesson is its own", async () => {
    const { id: lifelineId, people } = await concepcion()
    expect(await tonight()).toMatchObject([{ id: lifelineId, met: null, ownStudy: false, study: { slug: "the-vine" } }])
    const meeting = { id: newId(), day: today, lifelineId, people: people.map((one) => one.memberId) }
    expect((await weMet(request("POST", meeting))).status).toBe(200)
    expect((await tonight())[0].met).toMatchObject({ id: meeting.id, recordedBy: await id("Paolo"), people: expect.arrayContaining(meeting.people) })
    await takeBack(request("DELETE"), withId(meeting.id))
    expect((await tonight())[0].met).toBeNull()

    const own = (await everything()).studies.find((study) => study.slug === "talking-with-god")!
    await changeLifeline(request("PATCH", { studyId: own.id }), withId(lifelineId))
    expect(await tonight()).toMatchObject([{ ownStudy: true, study: { slug: "talking-with-god" } }])
    await changeLifeline(request("PATCH", { studyId: null }), withId(lifelineId))
  })
})

describe("a person's page", () => {
  const of = async (first: string) => ((await reply(await person(request("GET"), withId(await id(first))))).body as PersonDetail).discipling!

  it("has each time they met in words, with what's needed to put it right", async () => {
    const { met, discipler } = await of("Joshua")
    const paolo = await id("Paolo")
    expect(discipler).toEqual({ memberId: paolo, name: "Paolo Marasigan" })
    const alone = met.find((one) => one.lifelineId === null)!
    expect(alone).toMatchObject({ lifeline: null, leader: "Paolo Marasigan", ledBy: paolo, recordedBy: paolo, people: [await id("Joshua")], study: { slug: expect.any(String), title: expect.any(String) }, what: expect.any(String) })
    expect(met.find((one) => one.lifelineId)).toMatchObject({ lifeline: "Concepcion Lifeline" })
  })

  it("tells leaders who hopes to disciple them, and who they hope for", async () => {
    expect((await of("Timothy")).hopedBy).toMatchObject([{ name: "Paolo Marasigan" }])
    expect((await of("Paolo")).hopesFor).toMatchObject([{ name: "Timothy Garcia-Uy" }])
  })

  it("doesn't tell a leader who opens their own page", async () => {
    const paolo = await id("Paolo")
    await app.sql("insert into disciples (discipler_id, disciple_id, kind) values ($1, $2, 'prospect')", [await id("Andrea"), paolo])
    expect((await of("Paolo")).hopedBy).toEqual([])
    // Nor on Andrea's page, nor in what the Disciples page is made from.
    expect((await of("Andrea")).hopesFor.map((one) => one.name)).toEqual(["Bianca Soriano"])
    expect((await everything()).links.filter((link) => link.discipleId === paolo)).toEqual([])
    clearCookies()
    await login(request("POST", { email: "admin@example.com", pin: "2468" }))
    expect((await of("Paolo")).hopedBy).toMatchObject([{ name: "Andrea Villanueva" }])
    expect((await everything()).links.filter((link) => link.discipleId === paolo)).toHaveLength(1)
    await app.sql("delete from disciples where disciple_id = $1", [paolo])
  })
})
