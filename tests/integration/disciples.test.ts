import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse, FollowUpsResponse, HomeResponse, PersonDetail } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { DELETE as unlink, GET as disciples, POST as link } from "@/app/api/admin/disciples/route"
import { GET as followUps } from "@/app/api/admin/follow-ups/route"
import { GET as home } from "@/app/api/admin/home/route"
import { PATCH as changeLifeline } from "@/app/api/admin/lifelines/[id]/route"
import { POST as startLifeline } from "@/app/api/admin/lifelines/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as takeBack } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"

const app = startApp()
const today = manilaDay()
const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const everything = async () => (await reply(await disciples())).body as DisciplesResponse
const disciplerOf = async (first: string) => {
  const [data, disciple] = [await everything(), await id(first)]
  const found = data.links.find((one) => one.discipleId === disciple && one.kind === "disciple")
  return data.people.find((one) => one.memberId === found?.disciplerId)?.firstName ?? null
}

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
})

describe("who walks with whom", () => {
  it("is for leaders only", async () => {
    const pair = { disciplerId: await id("Paolo"), discipleId: await id("Kyla") }
    for (const answer of [
      await disciples(),
      await link(request("POST", pair)),
      await unlink(request("DELETE", pair)),
      await startLifeline(request("POST", { id: newId(), name: "Mine" })),
      await weMet(request("POST", { id: newId(), day: today, people: [pair.discipleId] })),
    ]) {
      expect(answer.status).toBe(403)
    }
  })

  it("comes without a single number, birthday or address", async () => {
    await asCore()
    const text = JSON.stringify(await everything())
    for (const row of await app.sql<Record<string, string | null>>("select email, contact_number, emergency_contact_number, address, birthdate::text from members")) {
      for (const [column, value] of Object.entries(row)) if (value) expect(text.includes(value), column).toBe(false)
    }
  })

  it("gives someone a new discipler in place of the old one", async () => {
    await asCore()
    expect(await disciplerOf("Kyla")).toBe("Hannah")
    const [kyla, bea, hannah] = [await id("Kyla"), await id("Bea"), await id("Hannah")]
    expect((await link(request("POST", { disciplerId: bea, discipleId: kyla, insteadOf: hannah }))).status).toBe(200)
    expect(await disciplerOf("Kyla")).toBe("Bea")
    expect((await unlink(request("DELETE", { disciplerId: bea, discipleId: kyla }))).status).toBe(200)
    expect(await disciplerOf("Kyla")).toBeNull()
    expect((await link(request("POST", { disciplerId: hannah, discipleId: kyla }))).status).toBe(200)
  })

  it("lets two leaders hope for the same person, and one of them begin", async () => {
    await asCore()
    const [tim, paolo, bea] = [await id("Timothy"), await id("Paolo"), await id("Bea")]
    const hoping = async () => (await everything()).links.filter((one) => one.discipleId === tim && one.kind === "prospect").map((one) => one.disciplerId)
    await link(request("POST", { disciplerId: bea, discipleId: tim, kind: "prospect" }))
    expect((await hoping()).sort()).toEqual([paolo, bea].sort())
    await link(request("POST", { disciplerId: paolo, discipleId: tim }))
    expect(await disciplerOf("Timothy")).toBe("Paolo")
    expect(await hoping()).toEqual([bea])
    // Hoping again changes nothing: she's his disciple already.
    await link(request("POST", { disciplerId: paolo, discipleId: tim, kind: "prospect" }))
    expect(await disciplerOf("Timothy")).toBe("Paolo")
  })

  it("gives a hope back that a leader undid without knowing of it", async () => {
    const [andrea, paolo, hannah] = [await id("Andrea"), await id("Paolo"), await id("Hannah")]
    const about = () => app.sql("select discipler_id as by, kind from disciples where disciple_id = $1 order by kind", [andrea])
    await app.sql("delete from disciples where disciple_id = $1", [andrea])
    await app.sql("insert into disciples (discipler_id, disciple_id, kind) values ($1, $3, 'disciple'), ($2, $3, 'prospect')", [hannah, paolo, andrea])
    const before = await about()
    // She moves herself to Paolo, and takes it back. Nobody has told her what he hopes.
    await asAdmin()
    expect((await link(request("POST", { disciplerId: paolo, discipleId: andrea, insteadOf: hannah }))).status).toBe(200)
    expect(await about()).toEqual([{ by: paolo, kind: "disciple" }])
    expect((await link(request("POST", { disciplerId: hannah, discipleId: andrea, insteadOf: paolo }))).status).toBe(200)
    expect(await about()).toEqual(before)
    // The same with nobody before him.
    await app.sql("delete from disciples where disciple_id = $1 and kind = 'disciple'", [andrea])
    await link(request("POST", { disciplerId: paolo, discipleId: andrea }))
    expect((await unlink(request("DELETE", { disciplerId: paolo, discipleId: andrea }))).status).toBe(200)
    expect(await about()).toEqual([{ by: paolo, kind: "prospect" }])
    // Once it's been a while, the end is the end.
    await link(request("POST", { disciplerId: paolo, discipleId: andrea }))
    await app.sql("update disciples set created_at = now() - interval '1 day' where disciple_id = $1", [andrea])
    await unlink(request("DELETE", { disciplerId: paolo, discipleId: andrea }))
    expect(await about()).toEqual([])
  })

  it("says no to oneself and to someone who's gone", async () => {
    await asCore()
    const paolo = await id("Paolo")
    expect((await link(request("POST", { disciplerId: paolo, discipleId: paolo }))).status).toBe(400)
    expect((await link(request("POST", { disciplerId: paolo, discipleId: newId() }))).status).toBe(404)
    expect((await link(request("POST", { disciplerId: "x", discipleId: paolo }))).status).toBe(400)
  })
})

describe("a Lifeline", () => {
  it("is saved once however often it's sent, then changed, then closed", async () => {
    await asCore()
    const [paolo, gab, nate] = [await id("Paolo"), await id("Gabriel"), await id("Nathaniel")]
    const lifelineId = newId()
    const body = { id: lifelineId, name: " Tañong Lifeline ", day: 3, startTime: "19:30", place: "Church, 2nd floor", join: [{ memberId: paolo, role: "leader" }, { memberId: gab, role: "member" }] }
    for (let i = 0; i < 2; i++) expect((await startLifeline(request("POST", body))).status).toBe(200)
    const mine = async () => (await everything()).lifelines.filter((one) => one.id === lifelineId)
    expect(await mine()).toMatchObject([{ name: "Tañong Lifeline", day: 3, startTime: "19:30:00", active: true, met: [] }])

    const change = (patch: object) => changeLifeline(request("PATCH", patch), withId(lifelineId))
    expect((await change({ join: [{ memberId: nate, role: "co_leader" }], leave: [gab] })).status).toBe(200)
    expect((await mine())[0].people.map((one) => one.memberId).sort()).toEqual([paolo, nate].sort())
    expect((await change({ active: false })).status).toBe(200)
    expect((await mine())[0]).toMatchObject({ active: false, name: "Tañong Lifeline" })
    // Closed ones go to the end.
    expect((await everything()).lifelines.at(-1)!.id).toBe(lifelineId)
    expect((await reply(await change({ name: "" }))).body.error).toBe("Give the Lifeline a name.")
    expect((await change({ day: 9 })).status).toBe(400)
    expect((await changeLifeline(request("PATCH", { active: true }), withId(newId()))).status).toBe(404)
    await app.sql("delete from lifelines where id = $1", [lifelineId])
  })
})

describe("we met", () => {
  it("is on both their records, and is one meeting even when it's sent twice", async () => {
    await asCore()
    const [gab, meetup] = [await id("Gabriel"), newId()]
    const body = { id: meetup, day: today, people: [gab, await id("Paolo")], passage: "jn 15:1-8" }
    for (let i = 0; i < 2; i++) expect((await weMet(request("POST", body))).status).toBe(200)
    const data = await everything()
    const met = data.people.find((one) => one.memberId === gab)!.lastMet!
    // Whoever records it is the other one, not a person who was met.
    expect(met).toMatchObject({ id: meetup, day: today, passage: "John 15:1-8", ledBy: await id("Paolo"), people: [gab] })
    expect((await takeBack(request("DELETE"), withId(meetup))).status).toBe(200)
    expect((await everything()).people.find((one) => one.memberId === gab)!.lastMet!.id).not.toBe(meetup)
    expect((await takeBack(request("DELETE"), withId(meetup))).status).toBe(404)
  })

  it("can only be changed by whoever recorded it, or an admin", async () => {
    await asAdmin()
    const [sofia, meetup] = [await id("Sofia"), newId()]
    await weMet(request("POST", { id: meetup, day: today, people: [sofia] }))
    clearCookies()
    await asCore()
    expect((await weMet(request("POST", { id: meetup, day: today, people: [await id("Kyla")] }))).status).toBe(403)
    expect((await takeBack(request("DELETE"), withId(meetup))).status).toBe(403)
    clearCookies()
    await asAdmin()
    expect((await takeBack(request("DELETE"), withId(meetup))).status).toBe(200)
  })

  it("asks for a day that has been, people, and a passage that exists", async () => {
    await asCore()
    const people = [await id("Gabriel")]
    const said = async (patch: object) => (await reply(await weMet(request("POST", { id: newId(), day: today, people, ...patch })))).body.error
    expect(await said({ day: addDays(today, 1) })).toMatch(/hasn't come yet/)
    expect(await said({ people: [] })).toBe("Choose who was there.")
    expect(await said({ people: [await id("Paolo")] })).toBe("Choose who you met with.")
    expect(await said({ passage: "John 3:99" })).toMatch(/couldn't find that passage/)
    expect(await said({ people: [newId()] })).toMatch(/no longer on file/)
    expect(await said({ lifelineId: newId() })).toBe("That Lifeline no longer exists.")
  })

  it("at a Lifeline was led by whoever leads it, not by an admin who only typed it in", async () => {
    await asAdmin()
    const data = await everything()
    const parang = data.lifelines.find((one) => one.name === "Parang Lifeline")!
    const meetup = newId()
    await weMet(request("POST", { id: meetup, day: today, lifelineId: parang.id, people: parang.people.map((one) => one.memberId) }))
    const [latest] = (await everything()).lifelines.find((one) => one.id === parang.id)!.met
    expect(latest).toMatchObject({ id: meetup, ledBy: await id("Bea") })
    await takeBack(request("DELETE"), withId(meetup))
  })
})

describe("the rest of the console", () => {
  it("shows a leader their Lifeline on the day it meets, with this week's lesson", async () => {
    await asCore()
    const { lifelinesToday } = (await reply(await home())).body as HomeResponse
    expect(lifelinesToday).toMatchObject([{ name: "Concepcion Lifeline", startTime: "19:00:00", study: { title: "The vine", passage: "John 15:1-11" } }])
    clearCookies()
    await asAdmin()
    expect(((await reply(await home())).body as HomeResponse).lifelinesToday).toEqual([])
  })

  it("puts it on a person's page, with names", async () => {
    await asCore()
    await confirmPin(request("POST", { pin: "1357" }))
    const { discipling } = (await reply(await person(request("GET"), withId(await id("Hannah"))))).body as PersonDetail
    expect(discipling!.discipler!.name).toBe("Andrea Villanueva")
    expect(discipling!.disciples.map((one) => one.name).sort()).toEqual(["Faith Macaraeg", "Kyla Evangelista"])
    expect(discipling!.lifelines).toMatchObject([{ name: "Parang Lifeline", role: "co_leader", active: true }])
    expect(discipling!.met[0].day >= discipling!.met.at(-1)!.day).toBe(true)
  })

  it("doesn't call someone missing who was at a Lifeline last week", async () => {
    await asCore()
    const lists = async () => {
      const { missing, unsure } = (await reply(await followUps())).body as FollowUpsResponse
      return [...missing, ...unsure].map((one) => one.memberId)
    }
    const [someone] = await lists()
    const meetup = newId()
    await weMet(request("POST", { id: meetup, day: addDays(today, -7), people: [someone] }))
    expect(await lists()).not.toContain(someone)
    await takeBack(request("DELETE"), withId(meetup))
    expect(await lists()).toContain(someone)
  })
})
