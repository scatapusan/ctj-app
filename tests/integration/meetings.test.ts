import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse, Met, MyCircle } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { GET as everyMeeting } from "@/app/api/admin/lifelines/[id]/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as takeBack } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { POST as someoneNew } from "@/app/api/admin/members/route"
import { DELETE as takeBackMine, POST as weMetMine } from "@/app/api/attend/met/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"

/**
 * The Concepcion Lifeline: Paolo leads it, and he's a core leader. Joshua helps
 * lead it, and has only My page. Both of them record it, and put it right.
 */
const app = startApp()
const today = manilaDay()

const ids = new Map<string, string>()
const id = (first: string) => ids.get(first)!
const who = (people: string[]) => people.map((one) => [...ids].find(([, id]) => id === one)?.[0]).sort()

const asLeader = async (email: string, pin: string) => {
  clearCookies()
  expect((await login(request("POST", { email, pin }))).status).toBe(200)
}
const asPaolo = () => asLeader("core@example.com", "1357")
const asAdmin = () => asLeader("admin@example.com", "2468")
/** A core leader who has nothing to do with this Lifeline. */
const asMiguel = () => asLeader("miguel.ocampo@example.com", "7531")

const lifeline = async (name = "Concepcion Lifeline") => ((await reply(await disciples())).body as DisciplesResponse).lifelines.find((one) => one.name === name)!
const record = async (body: object) => reply(await weMet(request("POST", { day: today, ...body })))
const remove = async (meetup: string) => reply(await takeBack(request("DELETE"), withId(meetup)))

const joshua = () => ({ memberId: id("Joshua"), pin: "4321" })
const recordMine = async (body: object) => reply(await weMetMine(request("POST", { ...joshua(), day: today, ...body })))
const removeMine = async (meetup: string) => reply(await takeBackMine(request("DELETE", { ...joshua(), id: meetup })))
const mine = async () => ((await reply(await openProfile(request("POST", joshua())))).body.circle as MyCircle).lifelines[0]
const onFile = async () =>
  app.sql<{ id: string; people: string[]; passage: string | null; by: string }>(
    `select m.id, m.passage, created_by as by, array(select member_id::text from meetup_people where meetup_id = m.id) as people
       from meetups m join lifelines l on l.id = m.lifeline_id where l.name = 'Concepcion Lifeline' and met_on = $1`,
    [today],
  )

beforeAll(async () => {
  for (const row of await app.sql<{ id: string; first_name: string }>("select id, first_name from members")) ids.set(row.first_name, row.id)
  await app.sql("update members set is_youth_ya_core = true, pin = '7531' where first_name = 'Miguel'")
})
beforeEach(async () => {
  __resetRateLimit()
  await app.sql("delete from meetups where met_on = $1", [today])
  await asPaolo()
})

describe("an evening that a Lifeline's helper recorded", () => {
  it("is put right by its leader, and stays the helper's own", async () => {
    const { id: lifelineId } = await lifeline()
    const meetup = newId()
    expect((await recordMine({ id: meetup, lifelineId, people: [id("Joshua"), id("Gabriel")], passage: "John 15:1-11" })).status).toBe(200)
    expect((await record({ id: meetup, lifelineId, people: ["Paolo", "Joshua", "Gabriel", "Nathaniel"].map(id), passage: "John 15:1-11" })).status).toBe(200)
    const [saved, ...more] = await onFile()
    expect(more).toEqual([])
    expect(who(saved.people)).toEqual(["Gabriel", "Joshua", "Nathaniel", "Paolo"])
    expect(saved.by).toBe(id("Joshua"))
    expect((await remove(meetup)).status).toBe(200)
  })

  it("comes back to a leader who wanted to record it too, once, however often the reply gets lost", async () => {
    const { id: lifelineId } = await lifeline()
    const his = newId()
    await recordMine({ id: his, lifelineId, people: [id("Joshua"), id("Gabriel")] })
    const again = { id: newId(), lifelineId, people: ["Paolo", "Joshua"].map(id) }
    for (let i = 0; i < 2; i++) {
      const refused = await record(again)
      expect(refused).toMatchObject({ status: 409, body: { code: "ON_FILE", meeting: { id: his, day: today, recordedBy: id("Joshua") } } })
      expect(who((refused.body.meeting as Met).people)).toEqual(["Gabriel", "Joshua"])
    }
    expect(await onFile()).toHaveLength(1)
  })

  it("isn't for a core leader who doesn't lead it, unless they're an admin", async () => {
    const { id: lifelineId } = await lifeline()
    const meetup = newId()
    await recordMine({ id: meetup, lifelineId, people: [id("Joshua"), id("Gabriel")] })
    await asMiguel()
    const theirs = { id: meetup, lifelineId, people: [id("Paolo")] }
    expect(await record(theirs)).toEqual({ status: 403, body: { error: "Only whoever leads this Lifeline, or an admin, can change it." } })
    expect((await remove(meetup)).status).toBe(403)
    // Nor is he told what's in it. He may still record another evening for them.
    const refused = await record({ ...theirs, id: newId() })
    expect(refused).toEqual({ status: 409, body: { error: expect.stringMatching(/^Someone already recorded that day/) } })
    const other = newId()
    expect((await record({ ...theirs, id: other, day: addDays(today, -1) })).status).toBe(200)
    expect((await remove(other)).status).toBe(200)
    await asAdmin()
    expect((await record(theirs)).status).toBe(200)
    expect(who((await onFile())[0].people)).toEqual(["Paolo"])
  })
})

describe("an evening that the leader recorded, on the helper's own page", () => {
  /** Paolo records it with Vince, who only visited, and isn't in it. */
  async function byPaolo() {
    const { id: lifelineId } = await lifeline()
    const meetup = newId()
    expect((await record({ id: meetup, lifelineId, people: ["Paolo", "Gabriel", "Vince"].map(id), passage: "John 15:1-11" })).status).toBe(200)
    return { id: meetup, lifelineId }
  }

  it("is there to change, with everyone who was there by their short names, and who recorded it", async () => {
    const { id: meetup } = await byPaolo()
    const { onFile, people } = await mine()
    expect(onFile).toEqual({
      id: meetup, day: today, studyId: null, title: null, what: "John 15:1-11", recordedBy: "Paolo M.",
      people: [["Gabriel", "Gabriel L."], ["Paolo", "Paolo M."], ["Vince", "Vince A."]].map(([first, name]) => ({ memberId: id(first), name })),
    })
    expect(people.map((one) => one.name)).not.toContain("Vince A.")
  })

  it("is changed as one meeting, however often it's sent. The visitor stays, and a stranger doesn't get in", async () => {
    const { id: meetup, lifelineId } = await byPaolo()
    const body = { id: meetup, lifelineId, people: ["Joshua", "Gabriel", "Vince"].map(id), passage: "John 15:1-11" }
    for (let i = 0; i < 2; i++) {
      const { status, body: said } = await recordMine(body)
      expect(status).toBe(200)
      expect((said.circle as MyCircle).lifelines[0].onFile).toMatchObject({ id: meetup, recordedBy: "Paolo M.", people: [{ name: "You" }, { name: "Gabriel L." }, { name: "Vince A." }] })
      // What it answered with is what's there.
      expect(await mine()).toEqual((said.circle as MyCircle).lifelines[0])
    }
    const saved = await onFile()
    expect(saved).toHaveLength(1)
    expect(who(saved[0].people)).toEqual(["Gabriel", "Joshua", "Vince"])
    expect((await recordMine({ ...body, people: [id("Joshua"), id("Kyla")] })).status).toBe(403)
    expect((await removeMine(meetup)).status).toBe(200)
    expect((await removeMine(meetup)).status).toBe(200)
    expect(await onFile()).toEqual([])
  })

  it("comes back when he records it a second time, to be changed instead", async () => {
    const { id: meetup, lifelineId } = await byPaolo()
    const refused = await recordMine({ id: newId(), lifelineId, people: ["Joshua", "Nathaniel"].map(id) })
    expect(refused).toMatchObject({ status: 409, body: { code: "ON_FILE", meeting: { id: meetup, recordedBy: "Paolo M.", people: [{ name: "Gabriel L." }, { name: "Paolo M." }, { name: "Vince A." }] } } })
  })

  it("comes back to all but one of them when they all tap Save in the same second", async () => {
    const { id: lifelineId } = await lifeline()
    const replies = await Promise.all(
      Array.from({ length: 6 }, (_, i) => (i % 2 ? record : recordMine)({ id: newId(), lifelineId, people: [id("Joshua"), id("Gabriel")] })),
    )
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409, 409])
    const [saved, ...more] = await onFile()
    expect(more).toEqual([])
    for (const { status, body } of replies) if (status === 409) expect(body).toMatchObject({ code: "ON_FILE", meeting: { id: saved.id } })
  })

  it("isn't on the page of someone who's only in it", async () => {
    await byPaolo()
    await app.sql("update members set pin = '4321' where first_name = 'Ezekiel'")
    const { circle } = (await reply(await openProfile(request("POST", { memberId: id("Ezekiel"), pin: "4321" })))).body as { circle: MyCircle }
    expect(circle.lifelines[0]).toMatchObject({ leads: false, lastMet: { day: today, what: "John 15:1-11" }, onFile: null })
    expect(JSON.stringify(circle)).not.toMatch(/Vince|Gabriel L/)
  })
})

describe("two of them putting the same evening right", () => {
  it("don't undo each other: what each one changed is saved, and so is taking it back", async () => {
    const { id: lifelineId } = await lifeline()
    const meetup = newId()
    const reading = { studyId: null, passage: "John 15:1-11" }
    // Both have this on their phones.
    const was = { day: today, people: ["Joshua", "Gabriel"].map(id), ...reading }
    expect((await recordMine({ id: meetup, lifelineId, ...was })).status).toBe(200)

    // Paolo was there, and so was Nate. Joshua knows about Zeke, that it wasn't Gab, and what they read.
    expect((await record({ id: meetup, lifelineId, day: today, people: ["Joshua", "Gabriel", "Paolo", "Nathaniel"].map(id), ...reading, was })).status).toBe(200)
    const his = { id: meetup, lifelineId, day: today, people: ["Joshua", "Ezekiel"].map(id), studyId: null, passage: "Psalm 23", was }
    const { status, body } = await recordMine(his)
    expect(status).toBe(200)
    const [saved] = await onFile()
    expect(who(saved.people)).toEqual(["Ezekiel", "Joshua", "Nathaniel", "Paolo"])
    expect(saved.passage).toBe("Psalm 23")
    // His own page has all of it, and once more because the reply got lost changes nothing.
    expect((body.circle as MyCircle).lifelines[0].onFile!.people.map((one) => one.name)).toEqual(["You", "Ezekiel T.", "Nathaniel R.", "Paolo M."])
    expect((await recordMine(his)).status).toBe(200)
    expect(await onFile()).toEqual([saved])

    // Undo on Joshua's phone. What Paolo did stays.
    expect((await recordMine({ id: meetup, lifelineId, ...was, was: his })).status).toBe(200)
    const [undone] = await onFile()
    expect(who(undone.people)).toEqual(["Gabriel", "Joshua", "Nathaniel", "Paolo"])
    expect(undone.passage).toBe("John 15:1-11")
  })

  it("can put one from more than a year ago right, now that it can be seen", async () => {
    const { id: lifelineId } = await lifeline()
    const day = addDays(today, -400)
    const [{ id: meetup }] = await app.sql<{ id: string }>("insert into meetups (lifeline_id, met_on, led_by, created_by) values ($1, $2, $3, $3) returning id", [lifelineId, day, id("Paolo")])
    const was = { day, people: [], studyId: null, passage: null }
    const change = { id: meetup, lifelineId, day, people: [id("Paolo")] }
    expect((await record({ ...change, was })).status).toBe(200)
    expect((await record({ ...change, day: addDays(day, -1), was })).body.error).toMatch(/more than a year ago/)
    await app.sql("delete from meetups where id = $1", [meetup])
  })
})

describe("a Lifeline that has met for more than three months", () => {
  it("comes with its latest twelve and the last day of every lesson, and gives the rest when it's asked", async () => {
    const [{ id: lifelineId }] = await app.sql<{ id: string }>("insert into lifelines (name, day) values ('Nangka Lifeline', 3) returning id")
    await app.sql("insert into lifeline_people (lifeline_id, member_id, role) values ($1, $2, 'leader')", [lifelineId, id("Paolo")])
    const [vine, way] = await Promise.all(["the-vine", "the-way"].map(async (slug) => (await app.sql<{ id: string }>("select id from studies where slug = $1", [slug]))[0].id))
    const day = (week: number) => addDays(today, -7 * week)
    for (let week = 1; week <= 30; week++) {
      const people = [id("Paolo"), ...(week > 20 ? [id("Marco")] : [])]
      const studyId = week === 3 || week === 25 ? vine : week === 28 ? way : null
      expect((await record({ id: newId(), day: day(week), lifelineId, people, studyId })).status).toBe(200)
    }
    const { met, earlier, read } = await lifeline("Nangka Lifeline")
    expect(met.map((one) => one.day)).toEqual(Array.from({ length: 12 }, (_, i) => day(i + 1)))
    expect(earlier).toBe(true)
    expect(read).toEqual({ [vine]: day(3), [way]: day(28) })

    const all = (await reply(await everyMeeting(request("GET"), withId(lifelineId)))).body.met as Met[]
    expect(all).toHaveLength(30)
    expect(all.at(-1)).toMatchObject({ day: day(30), people: expect.arrayContaining([id("Marco")]) })
    expect((await lifeline()).earlier).toBe(false)
    // No PIN is asked for this, so it's ids, days and what they read, for this Lifeline only. No names, and nothing about anyone.
    for (const one of all) {
      expect(Object.keys(one).sort()).toEqual(["day", "id", "ledBy", "lifelineId", "passage", "people", "recordedBy", "studyId"])
      expect(one.lifelineId).toBe(lifelineId)
    }
    clearCookies()
    expect((await everyMeeting(request("GET"), withId(lifelineId))).status).toBe(403)
    await app.sql("delete from lifelines where id = $1", [lifelineId])
  })
})

describe("someone else was there", () => {
  const roles = async (lifelineId: string) =>
    new Map((await app.sql<{ member_id: string; role: string }>("select member_id, role from lifeline_people where lifeline_id = $1", [lifelineId])).map((row) => [row.member_id, row.role]))
  const called = (last: string) => app.sql("select id, first_name, email, is_guest, privacy_consent_at from members where last_name = $1", [last])

  it("saves the meeting, who joins and who is new in one go, and once, however often it's sent", async () => {
    const { id: lifelineId } = await lifeline()
    const before = await roles(lifelineId)
    const dodong = newId()
    const meeting = {
      id: newId(),
      lifelineId,
      people: [id("Paolo"), id("Bianca"), id("Vince"), dodong],
      join: [id("Bianca"), dodong],
      newcomers: [{ id: dodong, first_name: " Dodong ", last_name: "Salazar", contact_number: "0917 555 0901" }],
    }
    for (let i = 0; i < 2; i++) expect(await record(meeting)).toEqual({ status: 200, body: { ok: true } })
    // On file as at the door: a guest, whom nobody has asked about the privacy policy yet.
    expect(await called("Salazar")).toEqual([{ id: dodong, first_name: "Dodong", email: `guest-${dodong}@guest.local`, is_guest: true, privacy_consent_at: null }])
    const after = await roles(lifelineId)
    expect([after.get(id("Bianca")), after.get(dodong), after.has(id("Vince"))]).toEqual(["member", "member", false])
    expect(after.size).toBe(before.size + 2)
    const [saved, ...more] = await onFile()
    expect(more).toEqual([])
    expect(saved.people.sort()).toEqual([...meeting.people].sort())

    // Undo, and once more because its reply got lost.
    const undo = async () => reply(await takeBack(request("DELETE", { leave: meeting.join }), withId(meeting.id)))
    expect((await undo()).status).toBe(200)
    expect((await undo()).status).toBe(404)
    expect(await roles(lifelineId)).toEqual(before)
    expect(await onFile()).toEqual([])
    await app.sql("delete from members where id = $1", [dodong])
  })

  it("puts nobody on file, and nobody in the Lifeline, for a meeting that can't be saved", async () => {
    const { id: lifelineId } = await lifeline()
    const before = await roles(lifelineId)
    await recordMine({ id: newId(), lifelineId, people: [id("Joshua"), id("Gabriel")] })
    const dodong = newId()
    const meeting = { id: newId(), lifelineId, people: [id("Paolo"), id("Bianca"), dodong], join: [id("Bianca"), dodong], newcomers: [{ id: dodong, first_name: "Dodong", last_name: "Salazar", contact_number: null }] }
    expect(await record(meeting)).toMatchObject({ status: 409, body: { code: "ON_FILE" } })
    expect(await record({ ...meeting, newcomers: [{ id: dodong, first_name: "Dodong", last_name: "" }] })).toEqual({ status: 400, body: { error: "First and last name are required." } })
    expect((await record({ ...meeting, newcomers: [{ first_name: "Dodong", last_name: "Salazar" }] })).status).toBe(400)
    expect(await called("Salazar")).toEqual([])
    expect(await roles(lifelineId)).toEqual(before)
  })

  it("leaves out whoever wasn't there after all, and whoever helps lead by now keeps doing that", async () => {
    const { id: lifelineId } = await lifeline()
    const before = await roles(lifelineId)
    const dodong = newId()
    const meeting = { id: newId(), lifelineId, people: [id("Paolo"), id("Bianca")], join: [id("Bianca"), id("Joshua"), dodong], newcomers: [{ id: dodong, first_name: "Dodong", last_name: "Salazar", contact_number: null }] }
    expect((await record(meeting)).status).toBe(200)
    expect(await called("Salazar")).toEqual([])
    expect((await roles(lifelineId)).get(id("Joshua"))).toBe("co_leader")
    await app.sql("update lifeline_people set role = 'co_leader' where member_id = $1 and lifeline_id = $2", [id("Bianca"), lifelineId])
    expect((await record(meeting)).status).toBe(200)
    expect((await reply(await takeBack(request("DELETE", { leave: [id("Bianca")] }), withId(meeting.id)))).status).toBe(200)
    expect((await roles(lifelineId)).get(id("Bianca"))).toBe("co_leader")
    await app.sql("delete from lifeline_people where member_id = $1 and lifeline_id = $2", [id("Bianca"), lifelineId])
    expect(await roles(lifelineId)).toEqual(before)
  })

  it("takes someone out again who joined with a change to an evening that was on file", async () => {
    const { id: lifelineId } = await lifeline()
    const before = await roles(lifelineId)
    const meeting = { id: newId(), lifelineId, people: [id("Paolo")] }
    await record(meeting)
    await record({ ...meeting, people: [id("Paolo"), id("Bianca")], join: [id("Bianca")] })
    expect((await roles(lifelineId)).has(id("Bianca"))).toBe(true)
    for (let i = 0; i < 2; i++) expect((await record({ ...meeting, leave: [id("Bianca")] })).status).toBe(200)
    expect(await roles(lifelineId)).toEqual(before)
    expect(who((await onFile())[0].people)).toEqual(["Paolo"])
  })

  it("doesn't rewrite someone who is on file, whatever id is sent for a newcomer", async () => {
    const { id: lifelineId } = await lifeline()
    const kyla = await app.sql("select * from members where id = $1", [id("Kyla")])
    const { status } = await record({ id: newId(), lifelineId, people: [id("Paolo"), id("Kyla")], newcomers: [{ id: id("Kyla"), first_name: "Somebody", last_name: "Else", contact_number: null }] })
    expect(status).toBe(200)
    expect(await app.sql("select * from members where id = $1", [id("Kyla")])).toEqual(kyla)
    expect(await called("Else")).toEqual([])
    expect(who((await onFile())[0].people)).toEqual(["Kyla", "Paolo"])
  })

  it("asks whether someone is on file already without saving anything", async () => {
    const count = async () => (await app.sql<{ n: number }>("select count(*)::int as n from members"))[0].n
    const before = await count()
    const ask = async (first_name: string, last_name: string) => reply(await someoneNew(request("POST", { ask: true, member: { first_name, last_name, contact_number: null } })))
    expect(await ask("Bianca", "Soriano")).toMatchObject({ status: 409, body: { code: "MAYBE_SAME", people: [{ memberId: id("Bianca"), nickname: "Bibi" }] } })
    expect(await ask("Dodong", "Salazar")).toEqual({ status: 200, body: { ok: true } })
    expect((await ask("Dodong", "")).status).toBe(400)
    expect(await count()).toBe(before)
  })
})
