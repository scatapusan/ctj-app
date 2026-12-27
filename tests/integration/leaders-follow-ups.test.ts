import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { ContactResponse, FollowUpsResponse, HomeResponse, PersonListItem, Recap } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as mark } from "@/app/api/admin/checkin/route"
import { POST as closeDoor } from "@/app/api/admin/events/[id]/door/route"
import { GET as recap } from "@/app/api/admin/events/[id]/recap/route"
import { GET as followUps, POST as logFollowUp } from "@/app/api/admin/follow-ups/route"
import { GET as contact } from "@/app/api/admin/follow-ups/contact/route"
import { GET as home } from "@/app/api/admin/home/route"
import { GET as people } from "@/app/api/admin/members/route"

const app = startApp()
const today = manilaDay()
const id = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const eventId = async (name: string) => (await app.sql<{ id: string }>("select id from events where name = $1", [name]))[0].id
const addEvent = async (name: string, day: string, more: { mode?: string; start?: string | null } = {}) =>
  (
    await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode, start_time) values ($1, $2, $3, $4) returning id",
      [name, day, more.mode ?? "checkin", more.start === undefined ? "15:00" : more.start],
    )
  )[0].id
const names = (list: { firstName: string }[]) => list.map((one) => one.firstName).sort()

const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const care = async () => (await reply(await followUps())).body as FollowUpsResponse
const homePage = async () => (await reply(await home())).body as HomeResponse
const listed = async () => (await reply(await people())).body.people as PersonListItem[]
const recapOf = async (event: string) => (await reply(await recap(request("GET"), withId(event)))).body as Recap

/** That time today, in Marikina. */
const at = (clock: string) => vi.setSystemTime(new Date(`${today}T${clock}:00+08:00`))

beforeAll(async () => {
  // In the demo it began this very hour.
  await app.sql("update events set start_time = '15:00' where id = $1", [app.todayEventId])
})
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] })
  at("05:30")
  clearCookies()
  __resetRateLimit()
})
afterEach(() => void vi.useRealTimers())

describe("the next fellowship, in a message", () => {
  const ask = async (email: string, about: string) =>
    (await reply(await contact(request("GET", undefined, { url: `/?memberId=${await id(email)}&about=${about}` })))).body as ContactResponse

  it("is today's until it starts, and never a retreat", async () => {
    await asCore()
    const retreat = await addEvent("Encounter Retreat", addDays(today, 21), { mode: "retreat", start: "06:00" })
    expect((await ask("chloe.natividad@example.com", "welcome")).message).toContain("Our next fellowship is today at 3 PM.")
    expect((await ask("bianca.soriano@example.com", "welcome")).message).toContain("The next one is today at 3 PM. Hope to see you there!")
    at("15:30")
    const { message } = await ask("elijah.quiambao@example.com", "missed")
    expect(message).toMatch(/Our next fellowship is on \w+, \w+ \d+, 3 PM\./)
    expect(message).not.toContain("today")
    const [{ long }] = await app.sql<{ long: string }>("select to_char(event_date, 'FMDay, FMMonth FMDD') as long from events where name = 'New Year Fellowship'")
    expect(message).toContain(long)
    await app.sql("delete from events where id = $1", [retreat])
  })

  it("has no time when nobody has set one", async () => {
    await asCore()
    await app.sql("update events set start_time = null where name = 'Christmas Fellowship'")
    expect((await ask("chloe.natividad@example.com", "welcome")).message).toContain("Our next fellowship is today.")
    await app.sql("update events set start_time = '15:00' where name = 'Christmas Fellowship'")
  })

  it("isn't the one they have already come to", async () => {
    await asCore()
    const memberId = await id("bianca.soriano@example.com")
    await mark(request("POST", { eventId: app.todayEventId, memberId }))
    expect((await ask("bianca.soriano@example.com", "welcome")).message).not.toContain("today")
    await app.sql("delete from attendance where member_id = $1 and event_id = $2", [memberId, app.todayEventId])
  })
})

describe("who a message goes to", () => {
  it("never puts one person's name on another one's number", async () => {
    await asCore()
    const memberId = await id("grace.atienza@example.com")
    const camp = await addEvent("Camp", addDays(today, 40), { mode: "retreat" })
    await app.sql(
      "insert into attendance (member_id, event_id, status, guardian_name, guardian_contact) values ($1, $2, 'registered', 'Nora Atienza', '0917 333 4444 / 0928 555 6666')",
      [memberId, camp],
    )
    const ask = async () => (await reply(await contact(request("GET", undefined, { url: `/?memberId=${memberId}&about=missed` })))).body
    const profile = (name: string | null, number: string | null) =>
      app.sql("update members set emergency_contact_name = $2, emergency_contact_number = $3 where id = $1", [memberId, name, number])

    // The profile has a name without a number. Both numbers Nora left are there to try.
    await profile("Tita Baby (kapitbahay)", null)
    expect(await ask()).toMatchObject({ name: "Nora Atienza", number: "0917 333 4444 / 0928 555 6666", missingGuardian: false })
    // And the other way round.
    await profile(null, "09181234567")
    expect(await ask()).toMatchObject({ name: null, number: "0918 123 4567", missingGuardian: false })

    await profile(null, null)
    await app.sql("delete from events where id = $1", [camp])
  })
})

describe("who is new", () => {
  const isNew = (list: PersonListItem[]) => names(list.filter((one) => one.kind === "first-timer" && !one.core && !one.admin))

  it("is the same on Home, Follow-ups and People, all day long and with a retreat in between", async () => {
    await app.sql("delete from follow_ups")
    await app.sql("delete from attendance where event_id = $1", [app.todayEventId])
    const [barkada] = await app.sql<{ day: string }>("select event_date::text as day from events where name = 'Barkada Night'")
    const retreat = await addEvent("November Retreat", addDays(barkada.day, 14), { mode: "retreat" })
    await app.sql("insert into attendance (member_id, event_id) values ($1, $2)", [await id("hannah.pascual@example.com"), retreat])
    await asCore()

    const before = names((await care()).firstTimers)
    // Three who came once, in October, and weren't there in November.
    expect(before).toEqual(expect.arrayContaining(["Adrian", "Shaina", "Timothy"]))
    for (const someoneIsIn of [false, true]) {
      if (someoneIsIn) await mark(request("POST", { eventId: app.todayEventId, memberId: await id("carl.dimaculangan@example.com") }))
      const list = await care()
      expect(names(list.firstTimers)).toEqual(before)
      expect(isNew(await listed())).toEqual(before)
      expect((await homePage()).followUps.waiting).toBe(list.firstTimers.length + list.missing.length)
    }
    await app.sql("delete from events where id = $1", [retreat])
  })

  it("isn't waiting for a hello any more once a leader has marked them Not now", async () => {
    await asCore()
    const waiting = (await homePage()).followUps.waiting
    const { memberId } = (await care()).firstTimers[0]
    await logFollowUp(request("POST", { memberId, action: "not_now" }))
    expect((await homePage()).followUps.waiting).toBe(waiting - 1)
    expect((await care()).firstTimers.map((one) => one.memberId)).toContain(memberId)
    await app.sql("delete from follow_ups where member_id = $1", [memberId])
  })

  it("includes someone who signed up for a retreat weeks before, everywhere", async () => {
    const day = addDays(today, -10)
    const retreat = await addEvent("Past Retreat", day, { mode: "retreat" })
    const [{ id: lea }] = await app.sql<{ id: string }>(
      "insert into members (email, first_name, last_name, birthdate, created_at) values ('lea@example.com', 'Lea', 'Newcomer', '2009-01-01', $1) returning id",
      [`${addDays(day, -20)}T04:00:00Z`],
    )
    await app.sql(
      "insert into attendance (member_id, event_id, status, checked_in_at, attended_at) values ($1, $2, 'attended', $3, $4)",
      [lea, retreat, `${addDays(day, -20)}T04:00:00Z`, `${day}T01:00:00Z`],
    )
    await asCore()
    expect(names((await recapOf(retreat)).firstTimers)).toEqual(["Lea"])
    expect(names((await care()).firstTimers)).toContain("Lea")
    expect(isNew(await listed())).toContain("Lea")
    expect((await homePage()).last).toMatchObject({ event: { name: "Past Retreat" }, firstTimers: 1 })
    await app.sql("delete from events where id = $1", [retreat])
    await app.sql("delete from members where id = $1", [lea])
  })

  it("isn't anybody whose record was brought over long after the event", async () => {
    // Before everything else in the demo, like the February one that came from the old app.
    const february = await addEvent("February Fellowship", addDays(today, -300))
    const imported = ["bea.santiago", "carl.dimaculangan", "marco.salonga"]
    for (const who of imported) await app.sql("insert into attendance (member_id, event_id) values ($1, $2)", [await id(`${who}@example.com`), february])
    await asCore()
    const { event, firstTimers } = await recapOf(february)
    expect(event.attended).toBe(3)
    expect(firstTimers).toEqual([])
    await app.sql("delete from events where id = $1", [february])
  })
})

describe("an event without a start time", () => {
  it("is something to put right, because the app can't know from when on to check people in", async () => {
    await asCore()
    expect((await homePage()).focus!.noTime).toBeUndefined()
    await app.sql("update events set start_time = null where id = $1", [app.todayEventId])
    expect((await homePage()).focus).toMatchObject({ noTime: true, event: { name: "Christmas Fellowship" } })
    await app.sql("update events set start_time = '15:00' where id = $1", [app.todayEventId])
  })
})

describe("two events on one day", () => {
  it("are the same one on Home as at the door: the first whose door is still open", async () => {
    await asCore()
    const prayer = await addEvent("Morning Prayer", today, { start: "09:00" })
    expect((await homePage()).focus!.event.name).toBe("Morning Prayer")
    await app.sql("update events set door_closed_at = now() where id = $1", [prayer])
    expect((await homePage()).focus!.event.name).toBe("Christmas Fellowship")
    const day = addDays(today, 10)
    const [late, early] = [await addEvent("Evening Service", day, { start: "18:00" }), await addEvent("Breakfast", day, { start: "07:00" })]
    expect((await homePage()).next!.name).toBe("Breakfast")
    await app.sql("delete from events where id = any($1)", [[prayer, late, early]])
  })

  it("both have their door on Home, also when nobody has said when one begins", async () => {
    await asCore()
    at("15:30")
    const band = await addEvent("Band Practice", today, { start: null })
    expect(await homePage()).toMatchObject({ focus: { event: { name: "Christmas Fellowship" } }, alsoOn: [{ id: band, name: "Band Practice", when: "today" }] })
    // The one that has a time isn't on yet, so whoever comes now is at the other one.
    at("08:00")
    expect(await homePage()).toMatchObject({ focus: { event: { name: "Band Practice" } }, alsoOn: [] })
    await app.sql("update events set start_time = null where id = $1", [app.todayEventId])
    const { focus, alsoOn } = await homePage()
    expect([focus!.event.name, ...alsoOn!.map(({ name }) => name)]).toEqual(["Band Practice", "Christmas Fellowship"])
    await app.sql("update events set start_time = '15:00' where id = $1", [app.todayEventId])
    await app.sql("delete from events where id = $1", [band])
  })
})

describe("someone whose first event was a retreat", () => {
  it("is thanked for the retreat, and a parent's number from the sign-up counts ever after", async () => {
    await asCore()
    const camp = await addEvent("Encounter Retreat", addDays(today, -2), { mode: "retreat" })
    const [{ id: lea }] = await app.sql<{ id: string }>(
      `insert into members (email, first_name, last_name, birthdate, created_at) values ('lea.camper@example.com', 'Lea', 'Camper', $1, now() - interval '20 days') returning id`,
      [addDays(today, -17 * 365)],
    )
    await app.sql(
      `insert into attendance (member_id, event_id, status, checked_in_at, attended_at, guardian_name, guardian_contact)
       values ($1, $2, 'attended', now() - interval '20 days', now() - interval '2 days', 'Nora', '0917 333 4444')`,
      [lea, camp],
    )
    const { message, number } = (await reply(await contact(request("GET", undefined, { url: `/?memberId=${lea}&about=welcome` })))).body as ContactResponse
    expect(message).toContain("Lea joined us at Encounter Retreat")
    expect(number).toBe("0917 333 4444")

    const before = (await recapOf(app.todayEventId)).noGuardian
    await mark(request("POST", { eventId: app.todayEventId, memberId: lea }))
    expect((await recapOf(app.todayEventId)).noGuardian).toBe(before)
    await app.sql("delete from members where id = $1", [lea])
    await app.sql("delete from events where id = $1", [camp])
  })
})

describe("a recap", () => {
  it("goes by the birthday they gave for that event, when their record has none", async () => {
    await asCore()
    const memberId = await id("grace.atienza@example.com")
    await app.sql("update members set birthdate = null where id = $1", [memberId])
    await mark(request("POST", { eventId: app.todayEventId, memberId }))
    const before = await recapOf(app.todayEventId)
    await app.sql("update attendance set birthdate = $1 where member_id = $2 and event_id = $3", [addDays(today, -20 * 365), memberId, app.todayEventId])
    const after = await recapOf(app.todayEventId)
    expect(after).toMatchObject({ noBirthday: before.noBirthday - 1, youth: before.youth + 1, noGuardian: before.noGuardian - 1 })
    await app.sql("delete from attendance where member_id = $1 and event_id = $2", [memberId, app.todayEventId])
  })
})

describe("a room counted after most people had gone home", () => {
  it("doesn't say who was missing", async () => {
    await asCore()
    const close = async (name: string, headcount: (names: number) => number) => {
      const event = await eventId(name)
      const [{ n }] = await app.sql<{ n: number }>("select count(*)::int as n from attendance where event_id = $1 and status = 'attended'", [event])
      await closeDoor(request("POST", { headcount: headcount(n) }), withId(event))
    }
    await close("Barkada Night", (n) => n)
    await close("Worship Night", (n) => n)
    const right = await care()
    expect(right.missing.length).toBeGreaterThan(3)

    await close("Worship Night", () => 6)
    const late = await care()
    expect(late.missing).toEqual([])
    expect(names(late.unsure)).toEqual(expect.arrayContaining(names(right.missing)))
    expect(late.completeLists).toBe(1)
  })
})

describe("what Home asks an admin", () => {
  const checks = async () => new Map((await homePage()).checks.map((check) => [check.id, check.text]))

  it("is about a retreat only while someone still remembers it", async () => {
    await asAdmin()
    const retreat = await eventId("Youth & YA Retreat")
    expect((await checks()).has("unmarked")).toBe(false)

    const move = (daysAgo: number) => app.sql("update events set event_date = $2 where id = $1", [retreat, addDays(today, -daysAgo)])
    await move(30)
    expect((await checks()).get("unmarked")).toBe("3 people signed up for Youth & YA Retreat and were never marked. Did they come?")
    await app.sql(
      "delete from attendance where id in (select id from attendance where event_id = $1 and status = 'registered' limit 2)",
      [retreat],
    )
    expect((await checks()).get("unmarked")).toBe("1 person signed up for Youth & YA Retreat and was never marked. Did they come?")
    await move(31)
    expect((await checks()).has("unmarked")).toBe(false)
  })

  it("says one when it's one", async () => {
    await asAdmin()
    expect((await checks()).get("pins")).toMatch(/^\d+ members haven't chosen a PIN yet\. Their pages stay locked until they do\.$/)
    await app.sql("update members set pin = '4829' where pin = '1234' and not is_guest and email <> 'faith.macaraeg@example.com'")
    expect((await checks()).get("pins")).toBe("1 member hasn't chosen a PIN yet. Their page stays locked until they do.")
    await app.sql("update members set photo_url = 'https://abc.cdn.bubble.io/f1/one.jpg' where email = 'faith.macaraeg@example.com'")
    expect((await checks()).get("photos")).toBe("1 profile photo is still on the old app, and will be lost when it closes.")
  })

  it("greets people at the next fellowship, not at a retreat only some go to", async () => {
    await asAdmin()
    const retreat = await addEvent("Encounter Retreat", addDays(today, 21), { mode: "retreat" })
    expect((await homePage()).birthdays.untilEvent).toBe("New Year Fellowship")
    await app.sql("delete from events where id = $1", [retreat])
  })
})
