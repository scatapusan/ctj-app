import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse, FollowUpsResponse, HomeResponse, MyCircle, PersonDetail } from "@/lib/api-types"
import { CAME, STUDIED, TALKED } from "@/lib/keeping-up"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { GET as followUps } from "@/app/api/admin/follow-ups/route"
import { GET as home } from "@/app/api/admin/home/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as onePerson } from "@/app/api/admin/members/[id]/route"
import { DELETE as takeBack, POST as weTalked } from "@/app/api/admin/talks/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"
import { DELETE as takeBackMine, POST as weTalkedMine } from "@/app/api/attend/talked/route"

/** "We talked": by a core leader in the console, and by Joshua, who disciples Ian and has only My page. */
const app = startApp()
const today = manilaDay()
const ids = new Map<string, string>()
const id = (first: string) => ids.get(first)!

const asLeader = async (email: string, pin: string) => {
  clearCookies()
  expect((await login(request("POST", { email, pin }))).status).toBe(200)
}
const asPaolo = () => asLeader("core@example.com", "1357")
const asAndrea = () => asLeader("admin@example.com", "2468")

const talked = async (body: object) => reply(await weTalked(request("POST", { id: newId(), day: today, how: "talked", ...body })))
const undo = async (talk: string) => reply(await takeBack(request("DELETE", { id: talk })))
const personOn = async (first: string) => ((await reply(await disciples())).body as DisciplesResponse).people.find((one) => one.memberId === id(first))!
const onFile = (first: string) =>
  app.sql<{ id: string; by: string; day: string; how: string }>("select id, leader_id as by, talked_on::text as day, how from talks where member_id = $1 order by talked_on desc, how", [id(first)])

const joshua = () => ({ memberId: id("Joshua"), pin: "4321" })
const talkedMine = async (body: object) => reply(await weTalkedMine(request("POST", { ...joshua(), id: newId(), day: today, ...body })))
const mine = async () => ((await reply(await openProfile(request("POST", joshua())))).body.circle as MyCircle).disciples

beforeAll(async () => {
  for (const row of await app.sql<{ id: string; first_name: string }>("select id, first_name from members")) ids.set(row.first_name, row.id)
})
beforeEach(async () => {
  __resetRateLimit()
  await app.sql("delete from talks")
  await asPaolo()
})

describe("a leader who has talked with someone", () => {
  it("says so in one tap, for anyone, and everyone who leads can see when and who", async () => {
    // Ezekiel is his. Nobody has talked with him yet, and he comes to the Lifeline.
    expect(await personOn("Ezekiel")).toMatchObject({ talked: null, study: { at: "Concepcion Lifeline" } })
    expect((await talked({ personId: id("Ezekiel") })).status).toBe(200)
    expect((await talked({ personId: id("Princess"), day: addDays(today, -3), how: "called" })).status).toBe(200)
    await asAndrea()
    const zeke = await personOn("Ezekiel")
    expect(zeke.talked).toEqual({ day: today, how: "talked", by: id("Paolo") })
    expect(zeke.weeks).toHaveLength(12)
    expect(zeke.weeks.at(-1)! & TALKED).toBe(TALKED)
    expect((await personOn("Princess")).talked).toEqual({ day: addDays(today, -3), how: "called", by: id("Paolo") })
  })

  it("can send it twice after a lost reply, and take back their own", async () => {
    const one = { id: newId(), personId: id("Ezekiel") }
    expect([(await talked(one)).status, (await talked(one)).status]).toEqual([200, 200])
    // A second tap has an id of its own, and is told which one it's kept under.
    expect(await talked({ personId: id("Ezekiel") })).toMatchObject({ status: 200, body: { id: one.id } })
    expect(await onFile("Ezekiel")).toEqual([{ id: one.id, by: id("Paolo"), day: today, how: "talked" }])
    expect([(await undo(one.id)).status, (await undo(one.id)).status]).toEqual([200, 200])
    expect(await onFile("Ezekiel")).toEqual([])
  })

  it("can't take back somebody else's, and an admin can", async () => {
    const [his, hers] = [newId(), newId()]
    await talked({ id: his, personId: id("Ezekiel") })
    await asAndrea()
    await talked({ id: hers, personId: id("Ezekiel") })
    await asPaolo()
    await undo(hers)
    expect((await onFile("Ezekiel")).map((one) => one.id).sort()).toEqual([his, hers].sort())
    await asAndrea()
    await undo(his)
    expect((await onFile("Ezekiel")).map((one) => one.id)).toEqual([hers])
  })

  it("isn't taken at their word for a day that can't be, themselves, or somebody who's gone", async () => {
    for (const wrong of [{ personId: id("Ezekiel"), day: addDays(today, 1) }, { personId: id("Ezekiel"), how: "prayed" }, { personId: id("Paolo") }, { personId: "zeke" }]) {
      expect((await talked(wrong)).status, JSON.stringify(wrong)).toBe(400)
    }
    expect(await talked({ personId: newId() })).toMatchObject({ status: 404, body: { error: "That person is no longer on file." } })
    clearCookies()
    expect((await talked({ personId: id("Ezekiel") })).status).toBe(403)
    expect(await app.sql("select 1 from talks")).toEqual([])
  })

  it("finds it on that person's page, with who it was", async () => {
    await talked({ personId: id("Ezekiel"), day: addDays(today, -9), how: "messaged" })
    await talked({ personId: id("Ezekiel") })
    const { talks } = (await reply(await onePerson(request("GET"), withId(id("Ezekiel"))))).body as PersonDetail
    expect(talks).toMatchObject([
      { day: today, how: "talked", by: { memberId: id("Paolo"), name: "Paolo Marasigan" } },
      { day: addDays(today, -9), how: "messaged" },
    ])
    // A message from Follow-ups is one of them, and only whoever tapped it can take it back there.
    await app.sql("insert into follow_ups (member_id, leader_id, leader_name, action, created_at) values ($1, $2, 'Andrea', 'messaged', now())", [id("Ezekiel"), id("Andrea")])
    const withMessage = (await reply(await onePerson(request("GET"), withId(id("Ezekiel"))))).body as PersonDetail
    expect(withMessage.talks.find((one) => one.followUp)).toMatchObject({ day: today, how: "messaged", by: { name: "Andrea Villanueva" } })
    await app.sql("delete from follow_ups where member_id = $1", [id("Ezekiel")])
    // Whoever noted it can leave, and it stays. Whoever it's about can leave, and it goes.
    await app.sql("update talks set leader_id = null where how = 'messaged'")
    const after = (await reply(await onePerson(request("GET"), withId(id("Ezekiel"))))).body as PersonDetail
    expect(after.talks[1].by).toBeNull()
  })
})

describe("a year of it", () => {
  it("is all on their page, and in the file for whoever asks what we have", async () => {
    await app.sql("insert into talks (member_id, leader_id, talked_on, how) select $1, $2, $3::date - 7 * n, 'talked' from generate_series(0, 51) n", [id("Ezekiel"), id("Paolo"), today])
    await app.sql("insert into follow_ups (member_id, leader_id, leader_name, action) select $1, $2, 'Paolo', 'claimed' from generate_series(1, 14)", [id("Ezekiel"), id("Paolo")])
    const { talks, followUps } = (await reply(await onePerson(request("GET"), withId(id("Ezekiel"))))).body as PersonDetail
    expect([talks.length, followUps.length]).toEqual([52, 14])
    await app.sql("delete from follow_ups where member_id = $1", [id("Ezekiel")])
  })
})

describe("an event that hasn't been yet", () => {
  it("isn't somebody's last Bible study, though a wrong tap says they came", async () => {
    const [next] = await app.sql<{ id: string }>("select id from events where event_date > $1 order by event_date limit 1", [today])
    await app.sql("update events set passage = 'Psalm 100' where id = $1", [next.id])
    const before = (await personOn("Kyla")).study
    await app.sql("insert into attendance (member_id, event_id, status) values ($1, $2, 'attended')", [id("Kyla"), next.id])
    expect((await personOn("Kyla")).study).toEqual(before)
    await app.sql("delete from attendance where member_id = $1 and event_id = $2", [id("Kyla"), next.id])
  })
})

describe("the last twelve weeks", () => {
  it("have the Lifeline, tonight's lesson and who came, each in its own way", async () => {
    // Everyone who is here tonight, at a fellowship with a lesson.
    const [here] = await app.sql<{ id: string }>("select member_id as id from attendance where event_id = $1 and status = 'attended' limit 1", [app.todayEventId])
    const { weeks, study } = ((await reply(await disciples())).body as DisciplesResponse).people.find((one) => one.memberId === here.id)!
    expect(weeks.at(-1)! & (CAME | STUDIED)).toBe(CAME | STUDIED)
    expect(study?.day).toBe(today)
  })
})

describe("Follow-ups", () => {
  const list = async () => {
    const { firstTimers, missing } = (await reply(await followUps())).body as FollowUpsResponse
    return [...firstTimers, ...missing]
  }

  it("knows who has been talked with from any other page, so two leaders don't send the same hello", async () => {
    await app.sql("delete from follow_ups")
    const waiting = (await list()).filter((one) => !one.latest)
    const [tim, bibi] = waiting
    // From the map, or on their page.
    await talked({ personId: tim.memberId, how: "messaged" })
    await talked({ personId: bibi.memberId, how: "called" })
    await asAndrea()
    const after = await list()
    const latest = (who: { memberId: string }) => after.find((one) => one.memberId === who.memberId)!.latest
    expect(latest(tim)).toMatchObject({ action: "messaged", by: "Paolo" })
    expect(latest(bibi)).toMatchObject({ action: "called", by: "Paolo" })
    expect(manilaDay(latest(tim)!.at)).toBe(today)
    // What a leader heard back says more than that somebody called.
    await app.sql("insert into follow_ups (member_id, leader_id, leader_name, action) values ($1, $2, 'Andrea', 'coming')", [bibi.memberId, id("Andrea")])
    expect((await list()).find((one) => one.memberId === bibi.memberId)!.latest).toMatchObject({ action: "coming", by: "You" })
  })
})

describe("Home", () => {
  const waiting = async () => ((await reply(await home())).body as HomeResponse).disciples
  const names = async () => (await waiting()).people.map((one) => one.firstName)

  it("has this leader's own disciples who've waited two weeks, whoever has waited longest first", async () => {
    await app.sql("delete from meetups where lifeline_id is null")
    await talked({ personId: id("Gabriel"), day: addDays(today, -20) })
    await talked({ personId: id("Joshua"), day: addDays(today, -14) })
    // Nobody has talked with Ezekiel. Two weeks to the day isn't long yet.
    expect(await waiting()).toMatchObject({
      waiting: 2,
      people: [
        { firstName: "Ezekiel", talked: null, minor: false },
        { firstName: "Gabriel", talked: { day: addDays(today, -20), how: "talked", by: "You" } },
      ],
    })
    await talked({ personId: id("Ezekiel") })
    expect(await names()).toEqual(["Gabriel"])
  })

  it("says who talked with them when it was somebody else, and doesn't have their address", async () => {
    await app.sql("delete from meetups where lifeline_id is null")
    await asAndrea()
    await talked({ personId: id("Gabriel"), day: addDays(today, -30), how: "called" })
    await asPaolo()
    const { people } = await waiting()
    expect(people.find((one) => one.firstName === "Gabriel")!.talked).toEqual({ day: addDays(today, -30), how: "called", by: "Andi" })
    expect(JSON.stringify(people)).not.toMatch(/Sampaguita|0917|@example/)
  })
})

describe("someone with only My page", () => {
  it("says so about their own disciples, with their own PIN, and takes it back", async () => {
    expect((await mine())[0]).toMatchObject({ name: "Christian L.", talked: null })
    const one = newId()
    const { status, body } = await talkedMine({ id: one, personId: id("Christian"), day: addDays(today, -1) })
    expect(status).toBe(200)
    expect((body.circle as MyCircle).disciples[0].talked).toEqual({ id: one, day: addDays(today, -1) })
    expect((await mine())[0].talked).toEqual({ id: one, day: addDays(today, -1) })
    // Once more, to be sure, is still one.
    expect((await talkedMine({ personId: id("Christian"), day: addDays(today, -1) })).body.id).toBe(one)
    expect(await onFile("Christian")).toHaveLength(1)
    // Their leaders see it too.
    expect((await personOn("Christian")).talked).toEqual({ day: addDays(today, -1), how: "talked", by: id("Joshua") })

    const undone = await reply(await takeBackMine(request("DELETE", { ...joshua(), id: one })))
    expect((undone.body.circle as MyCircle).disciples[0].talked).toBeNull()
  })

  it("can't about anybody else, with a wrong PIN, or say how they called", async () => {
    expect((await talkedMine({ personId: id("Ezekiel") })).status).toBe(403)
    expect((await talkedMine({ personId: id("Christian"), pin: "9999" })).status).toBe(401)
    expect((await talkedMine({ personId: id("Christian"), day: addDays(today, 1) })).status).toBe(400)
    expect(await app.sql("select 1 from talks")).toEqual([])
    await talkedMine({ personId: id("Christian"), how: "called" })
    expect(await onFile("Christian")).toMatchObject([{ how: "talked" }])
  })

  it("isn't told what a leader noted about them or their disciples", async () => {
    await talked({ personId: id("Christian") })
    await talked({ personId: id("Joshua") })
    expect((await mine())[0].talked).toBeNull()
    expect(JSON.stringify((await reply(await openProfile(request("POST", joshua())))).body)).not.toContain('"how"')
    // Nor can they take a leader's away.
    const [{ id: hers }] = await onFile("Christian")
    await takeBackMine(request("DELETE", { ...joshua(), id: hers }))
    expect(await onFile("Christian")).toHaveLength(1)
  })
})
