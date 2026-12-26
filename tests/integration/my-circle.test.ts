import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import type { MyCircle } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { DELETE as takeBack, POST as weMet } from "@/app/api/attend/met/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"

/**
 * My page belongs to a member, not to a leader. Hannah disciples Kyla and Faith
 * and helps Bea lead the Parang Lifeline, and none of that makes their details
 * hers to read, or anybody else's meetings hers to write.
 */

const app = startApp()
const today = manilaDay()
const PIN = "7351"

const ids = new Map<string, string>()
const id = (first: string) => ids.get(first)!
const open = async (first: string) => (await reply(await openProfile(request("POST", { memberId: id(first), pin: PIN })))).body
const circle = async (first: string) => (await open(first)).circle as MyCircle
const lifeline = async (name: string) => (await app.sql<{ id: string }>("select id from lifelines where name = $1", [name]))[0].id
const meeting = (meetup: string) =>
  app.sql(
    `select to_char(met_on, 'YYYY-MM-DD') as day, led_by, created_by, lifeline_id, study_id, passage,
            array(select member_id::text from meetup_people where meetup_id = m.id) as people
       from meetups m where id = $1`,
    [meetup],
  )

const met = (first: string, body: object, pin = PIN) => weMet(request("POST", { memberId: id(first), pin, day: today, lifelineId: null, ...body }))
const undo = (first: string, meetup: string, pin = PIN) => takeBack(request("DELETE", { memberId: id(first), pin, id: meetup }))

beforeAll(async () => {
  for (const row of await app.sql<{ id: string; first_name: string }>("select id, first_name from members")) ids.set(row.first_name, row.id)
  await app.sql("update members set pin = $1 where not is_guest", [PIN])
})
beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("someone's circle, on their own page", () => {
  it("shows someone who helps lead who is in it, who walks with them and whom they walk with", async () => {
    const hannah = await circle("Hannah")
    expect(hannah.discipler).toBe("Andrea V.")
    expect(hannah.lifelines).toMatchObject([
      {
        name: "Parang Lifeline",
        startTime: "18:00:00",
        place: "Parang covered court",
        leads: true,
        leaders: [{ memberId: id("Bea"), name: "Bea S." }],
        study: { slug: "the-vine", passage: "John 15:1-11" },
        lastMet: { what: expect.stringMatching(/^John/) },
      },
    ])
    expect(hannah.lifelines[0].people).toEqual(
      [["Alyssa", "C."], ["Denise", "A."], ["Faith", "M."], ["Kyla", "E."], ["Princess", "A."]].map(([first, initial]) => ({
        memberId: id(first),
        name: `${first} ${initial}`,
      })),
    )
    expect(hannah.disciples).toMatchObject([
      { memberId: id("Faith"), name: "Faith M.", minor: true, lastMet: { what: "Romans 5:6-11" }, next: { slug: "can-i-be-sure" } },
      { memberId: id("Kyla"), name: "Kyla E.", minor: true, lastMet: { what: "Romans 5:6-11" }, next: { slug: "can-i-be-sure" } },
    ])
    expect(hannah.thisWeek?.slug).toBe("the-vine")
  })

  it("gives someone who doesn't lead first names, and no way to record a meeting", async () => {
    const kyla = await circle("Kyla")
    expect(kyla).toMatchObject({ discipler: "Hannah P.", disciples: [] })
    const [parang] = kyla.lifelines
    expect(parang.leads).toBe(false)
    expect(parang.leaders).toEqual([{ memberId: null, name: "Bea S." }, { memberId: null, name: "Hannah P." }])
    expect(parang.people).toEqual(["Alyssa", "Denise", "Faith", "Princess"].map((name) => ({ memberId: null, name })))
  })

  it("tells two people with one first name apart", async () => {
    await app.sql("update members set first_name = 'Faith ' where id = $1", [id("Denise")])
    expect((await circle("Kyla")).lifelines[0].people.map((one) => one.name)).toEqual(["Alyssa", "Faith A.", "Faith M.", "Princess"])
    await app.sql("update members set first_name = 'Denise' where id = $1", [id("Denise")])
  })

  it("never has a number, a birthday, an address or a surname in it", async () => {
    const circles = [await circle("Hannah"), await circle("Paolo"), await circle("Kyla")]
    const names = circles.flatMap(({ discipler, lifelines, disciples }) => [
      discipler,
      ...[...lifelines.flatMap((one) => [...one.leaders, ...one.people]), ...disciples].map((one) => one.name),
    ])
    for (const row of await app.sql<Record<string, string | null>>(
      "select email, contact_number, emergency_contact_number, address, birthdate::text, last_name from members",
    )) {
      const { last_name, ...details } = row
      for (const [column, value] of Object.entries(details)) if (value) expect(JSON.stringify(circles).includes(value), column).toBe(false)
      expect(names.filter((name) => name?.includes(last_name!))).toEqual([])
    }
  })

  it("never tells anyone who hopes to disciple them", async () => {
    expect(await circle("Timothy")).toMatchObject({ discipler: null, lifelines: [], disciples: [] })
    expect(JSON.stringify(await circle("Timothy"))).not.toMatch(/Paolo/)
    // Nor is a hope shown to whoever has it as somebody they walk with.
    expect((await circle("Paolo")).disciples.map((one) => one.name)).toEqual(["Ezekiel T.", "Gabriel L.", "Joshua M."])
  })

  it("leaves out a Lifeline that has closed, and a lesson that isn't shown to people", async () => {
    const parang = await lifeline("Parang Lifeline")
    await app.sql("update lifelines set study_id = (select id from studies where slug = 'at-home') where id = $1", [parang])
    expect((await circle("Kyla")).lifelines[0].study).toBeNull()
    await app.sql("update lifelines set is_active = false, study_id = null where id = $1", [parang])
    expect((await circle("Kyla")).lifelines).toEqual([])
    await app.sql("update lifelines set is_active = true where id = $1", [parang])
  })

  it("puts the Lifeline that meets soonest first, and one that moves around last", async () => {
    const ezekiel = id("Ezekiel")
    for (const [name, day] of [["Aaa moves around", null], ["Bbb tomorrow", (new Date(`${today}T00:00:00Z`).getUTCDay() + 1) % 7]] as const) {
      const [{ id: made }] = await app.sql<{ id: string }>("insert into lifelines (name, day) values ($1, $2) returning id", [name, day])
      await app.sql("insert into lifeline_people (lifeline_id, member_id) values ($1, $2)", [made, ezekiel])
    }
    // His own always meets today.
    expect((await circle("Ezekiel")).lifelines.map((one) => one.name)).toEqual(["Concepcion Lifeline", "Bbb tomorrow", "Aaa moves around"])
    await app.sql("delete from lifelines where name in ('Aaa moves around', 'Bbb tomorrow')")
  })

  it("says it couldn't be read, and opens the rest of the page all the same", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined)
    await app.sql("revoke select on lifelines from service_role")
    const body = await open("Hannah")
    expect(body).toMatchObject({ ok: true, member: { first_name: "Hannah" }, circle: null, circleFailed: true })
    expect(body.events.length).toBeGreaterThan(0)
    await app.sql("grant select on lifelines to service_role")
    expect((await open("Hannah")).circleFailed).toBeUndefined()
    quiet.mockRestore()
  })
})

describe("recording a meeting without being a leader", () => {
  it("saves it once however often it's sent, moves on to the next lesson, and takes it back", async () => {
    const before = await circle("Hannah")
    const { next } = before.disciples[1]
    const meetup = newId()
    const body = { id: meetup, people: [id("Kyla"), id("Faith")], studyId: next!.id }
    let after: MyCircle | null = null
    for (let i = 0; i < 2; i++) {
      const { status, body: said } = await reply(await met("Hannah", body))
      expect(status).toBe(200)
      after = said.circle
    }
    expect(after!.disciples.map((one) => [one.lastMet, one.next!.slug])).toEqual([
      [{ day: today, what: next!.passage }, "the-helper"],
      [{ day: today, what: next!.passage }, "the-helper"],
    ])
    // What it answered with is what's there.
    expect(await circle("Hannah")).toEqual(after)
    const [row, ...more] = await meeting(meetup)
    expect(more).toEqual([])
    expect(row).toMatchObject({ day: today, led_by: id("Hannah"), created_by: id("Hannah"), lifeline_id: null })
    expect(row.people.sort()).toEqual([id("Kyla"), id("Faith")].sort())

    for (let i = 0; i < 2; i++) {
      const { status, body: said } = await reply(await undo("Hannah", meetup))
      expect(status).toBe(200)
      expect(said.circle).toEqual(before)
    }
    expect(await meeting(meetup)).toEqual([])
  })

  it("takes a Lifeline they help lead, whoever was there, and a passage however it's typed", async () => {
    const parang = await lifeline("Parang Lifeline")
    const meetup = newId()
    const day = addDays(today, -1)
    const there = [id("Hannah"), id("Bea"), id("Princess")]
    const { status, body } = await reply(await met("Hannah", { id: meetup, day, lifelineId: parang, people: there, passage: "jn 15:1-8" }))
    expect(status).toBe(200)
    expect(body.circle.lifelines[0].lastMet).toEqual({ day, what: "John 15:1-8" })
    // It was the Lifeline's, not something between Hannah and one of them.
    expect((await circle("Hannah")).disciples.map((one) => one.lastMet?.what)).toEqual(["Romans 5:6-11", "Romans 5:6-11"])
    expect((await circle("Kyla")).lifelines[0].lastMet).toEqual({ day, what: "John 15:1-8" })
    expect((await meeting(meetup))[0]).toMatchObject({ lifeline_id: parang, led_by: id("Hannah"), created_by: id("Hannah") })
    await undo("Hannah", meetup)
  })

  it("is only for their own people", async () => {
    const [parang, concepcion] = [await lifeline("Parang Lifeline"), await lifeline("Concepcion Lifeline")]
    const refused = async (first: string, body: object) => {
      const meetup = newId()
      const { status, body: said } = await reply(await met(first, { id: meetup, ...body }))
      expect(await meeting(meetup)).toEqual([])
      return [status, said.error]
    }
    const no = [403, expect.stringMatching(/^Your group has changed/)]
    // Somebody else's disciple, even together with her own.
    expect(await refused("Hannah", { people: [id("Joshua")] })).toEqual(no)
    expect(await refused("Hannah", { people: [id("Kyla"), id("Princess")] })).toEqual(no)
    // Someone who isn't in it, and a Lifeline that isn't hers.
    expect(await refused("Hannah", { lifelineId: parang, people: [id("Joshua")] })).toEqual(no)
    expect(await refused("Hannah", { lifelineId: concepcion, people: [id("Gabriel")] })).toEqual(no)
    expect(await refused("Hannah", { lifelineId: newId(), people: [id("Kyla")] })).toEqual(no)
    // Being in it isn't leading it.
    expect(await refused("Kyla", { lifelineId: parang, people: [id("Kyla"), id("Faith")] })).toEqual(no)
    // Hoping to disciple someone isn't discipling them.
    expect(await refused("Paolo", { people: [id("Timothy")] })).toEqual(no)
  })

  it("wants their PIN, for saving and for taking it back", async () => {
    const meetup = newId()
    const body = { id: meetup, people: [id("Kyla")] }
    expect((await met("Hannah", body, "0101")).status).toBe(401)
    expect((await met("Hannah", body, "")).status).toBe(400)
    expect(await meeting(meetup)).toEqual([])
    expect((await met("Hannah", body)).status).toBe(200)
    expect((await undo("Hannah", meetup, "0101")).status).toBe(401)
    expect(await meeting(meetup)).toHaveLength(1)
    expect((await undo("Hannah", meetup)).status).toBe(200)
  })

  it("leaves what somebody else recorded one on one alone, and a Lifeline's to those who lead it", async () => {
    const parang = await lifeline("Parang Lifeline")
    const [alone, together] = [newId(), newId()]
    expect((await met("Hannah", { id: alone, people: [id("Kyla")] })).status).toBe(200)
    expect((await met("Paolo", { id: alone, people: [id("Joshua")] })).status).toBe(403)
    expect((await undo("Paolo", alone)).status).toBe(403)
    expect((await met("Bea", { id: together, lifelineId: parang, people: [id("Bea"), id("Kyla")] })).status).toBe(200)
    const before = [await meeting(alone), await meeting(together)]
    // She was there. That isn't leading it.
    expect((await met("Kyla", { id: together, lifelineId: parang, people: [id("Kyla")] })).status).toBe(403)
    expect((await undo("Kyla", together)).status).toBe(403)
    expect([await meeting(alone), await meeting(together)]).toEqual(before)
    expect((await undo("Hannah", alone)).status).toBe(200)
    expect((await undo("Bea", together)).status).toBe(200)
  })

  it("keeps a Lifeline's meeting with the Lifeline, and with those who still lead it", async () => {
    const parang = await lifeline("Parang Lifeline")
    const meetup = newId()
    expect((await met("Hannah", { id: meetup, lifelineId: parang, people: [id("Hannah"), id("Kyla")] })).status).toBe(200)
    const [before] = await meeting(meetup)
    // As if it had been one on one, with someone who isn't in it.
    expect((await met("Hannah", { id: meetup, lifelineId: null, people: [id("Kyla")] })).status).toBe(403)

    await app.sql("delete from lifeline_people where lifeline_id = $1 and member_id = $2", [parang, id("Hannah")])
    const gone = { status: 403, body: { error: "You don't lead this Lifeline anymore. A leader can change this for you." } }
    expect(await reply(await met("Hannah", { id: meetup, lifelineId: parang, people: [id("Kyla")] }))).toEqual(gone)
    expect(await reply(await undo("Hannah", meetup))).toEqual(gone)
    expect(await meeting(meetup)).toEqual([before])
    await app.sql("insert into lifeline_people (lifeline_id, member_id, role) values ($1, $2, 'co_leader')", [parang, id("Hannah")])
    expect((await undo("Hannah", meetup)).status).toBe(200)
  })

  it("can't be used to fill what everybody's page has to read", async () => {
    const statuses: number[] = []
    for (let i = 0; i < 41; i++) {
      __resetRateLimit()
      statuses.push((await met("Hannah", { id: newId(), people: [id("Kyla")] })).status)
    }
    expect(statuses.at(-1)).toBe(429)
    expect(statuses.filter((status) => status === 200).length).toBeGreaterThan(20)
    await app.sql("delete from meetups where created_by = $1 and met_on = $2 and lifeline_id is null", [id("Hannah"), today])
    await app.sql("delete from auth_throttle")
  })

  it("asks for a day that has been, somebody who was there, and a passage that exists", async () => {
    const said = async (body: object) => (await reply(await met("Hannah", { id: newId(), people: [id("Kyla")], ...body }))).body.error
    expect(await said({ day: addDays(today, 1) })).toMatch(/hasn't come yet/)
    expect(await said({ people: [] })).toBe("Choose who was there.")
    expect(await said({ passage: "John 3:99" })).toBe("We couldn't find that passage. Type it like this: John 15:1-8.")
  })
})
