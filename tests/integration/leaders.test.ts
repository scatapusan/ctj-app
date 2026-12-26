import { randomUUID } from "node:crypto"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { FollowUpsResponse, HomeResponse, RepairsResponse } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as home } from "@/app/api/admin/home/route"
import { GET as events, POST as createEvent } from "@/app/api/admin/events/route"
import { DELETE as deleteEvent, PATCH as editEvent } from "@/app/api/admin/events/[id]/route"
import { POST as closeDoor } from "@/app/api/admin/events/[id]/door/route"
import { GET as followUps, POST as logFollowUp } from "@/app/api/admin/follow-ups/route"
import { GET as contact } from "@/app/api/admin/follow-ups/contact/route"
import { GET as person, PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { POST as mark } from "@/app/api/admin/checkin/route"
import { DELETE as deletePhotos } from "@/app/api/admin/attendance/photos/route"
import { DELETE as cancelRegistration, GET as attendanceList } from "@/app/api/admin/attendance/route"
import { GET as exportList } from "@/app/api/admin/attendance/export/route"
import { GET as repairs, POST as repair } from "@/app/api/admin/repairs/route"
import { GET as readLog } from "@/app/api/admin/log/route"
import { POST as recordSeminar } from "@/app/api/admin/events/[id]/seminar/route"

const app = startApp()
const today = manilaDay()
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const id = async (email: string) =>
  (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const eventId = async (name: string) => (await app.sql<{ id: string }>("select id from events where name = $1", [name]))[0].id
const care = async () => (await reply(await followUps())).body as FollowUpsResponse
const names = (people: { firstName: string }[]) => people.map((p) => p.firstName)

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("who to follow up", () => {
  // The demo comes with rooms already counted. These start before anyone has.
  beforeAll(async () => {
    await app.sql("update events set headcount = null, door_closed_at = null, door_closed_by = null")
    await app.sql("delete from follow_ups")
  })

  it("lists new faces from the last two events, and never a core leader", async () => {
    await asCore()
    const list = await care()
    expect(list.enabled).toBe(true)
    expect(list.firstTimers.length).toBeGreaterThan(2)
    const everyone = [...list.firstTimers, ...list.missing, ...list.unsure]
    expect(everyone.some((p) => p.core)).toBe(false)
    expect(JSON.stringify(list)).not.toMatch(/\b09\d{9}\b/)
  })

  it("won't say who has been missing until someone has counted the room twice", async () => {
    await asCore()
    const before = await care()
    expect(before.completeLists).toBe(0)
    expect(before.missing).toEqual([])
    expect(names(before.unsure)).toContain("Mikaela")

    for (const name of ["Barkada Night", "Worship Night"]) {
      const event = await eventId(name)
      const [{ n }] = await app.sql<{ n: number }>(
        "select count(*)::int as n from attendance where event_id = $1 and status = 'attended'",
        [event],
      )
      await closeDoor(request("POST", { headcount: n }), withId(event))
    }
    const after = await care()
    expect(after.completeLists).toBe(2)
    expect(names(after.missing)).toContain("Mikaela")
    expect(names(after.unsure)).not.toContain("Mikaela")
  })

  it("lets a leader say someone was there after all", async () => {
    await asCore()
    const memberId = await id("rica.baluyot@example.com")
    expect(names((await care()).missing)).toContain("Rica")
    await mark(request("POST", { eventId: await eventId("Worship Night"), memberId }))
    const list = await care()
    expect(names([...list.missing, ...list.unsure])).not.toContain("Rica")
  })

  it("shows who took it, and drops people who asked for space", async () => {
    await asCore()
    const memberId = await id("mikaela.rosales@example.com")
    const latest = async () => (await care()).missing.find((p) => p.memberId === memberId)?.latest
    expect((await logFollowUp(request("POST", { memberId, action: "messaged" }))).status).toBe(200)
    expect(await latest()).toMatchObject({ action: "messaged", by: "You" })
    await logFollowUp(request("POST", { memberId, action: "not_now" }))
    // Still there for the rest of the day, so the others know and a wrong tap can be put right.
    await asAdmin()
    expect(await latest()).toMatchObject({ action: "not_now", by: "Paolo" })
    await app.sql("update follow_ups set created_at = created_at - interval '1 day' where member_id = $1", [memberId])
    expect(names((await care()).missing)).not.toContain("Mikaela")
  })

  it("accepts only the taps on offer", async () => {
    await asCore()
    const memberId = await id("mikaela.rosales@example.com")
    expect((await logFollowUp(request("POST", { memberId, action: "gossip" }))).status).toBe(400)
    expect((await logFollowUp(request("POST", { memberId: randomUUID(), action: "claimed" }))).status).toBe(404)
  })
})

describe("who a leader may message", () => {
  const ask = async (email: string, about = "missed") =>
    (await reply(await contact(request("GET", undefined, { url: `/?memberId=${await id(email)}&about=${about}` })))).body

  it("is the parent, for anyone under 18", async () => {
    await asCore()
    const [{ emergency_contact_number }] = await app.sql("select emergency_contact_number from members where first_name = 'Kyla'")
    const body = await ask("kyla.evangelista@example.com", "welcome")
    expect(body).toMatchObject({ who: "guardian", name: "Mrs. Evangelista", missingGuardian: false })
    expect(body.number.replace(/ /g, "")).toBe(emergency_contact_number)
    expect(body.message).toMatch(/^Good day po! This is Paolo/)
  })

  it("is never the minor, even when no parent is on file", async () => {
    await asCore()
    const [{ contact_number }] = await app.sql("select contact_number from members where first_name = 'Kyla'")
    await app.sql("update members set emergency_contact_name = null, emergency_contact_number = null where first_name = 'Kyla'")
    await app.sql("update attendance set guardian_contact = null where member_id = (select id from members where first_name = 'Kyla')")
    const body = await ask("kyla.evangelista@example.com")
    expect(body).toMatchObject({ who: "guardian", number: null, missingGuardian: true })
    expect(JSON.stringify(body).replace(/ /g, "")).not.toContain(contact_number)
  })

  it("treats a missing birthday as under 18", async () => {
    await asCore()
    expect((await ask("grace.atienza@example.com")).who).toBe("guardian")
  })

  it("is the person themselves when they're an adult", async () => {
    await asCore()
    const body = await ask("rafael.buenaventura@example.com")
    expect(body.who).toBe("self")
    expect(body.number).toMatch(/^09\d\d \d{3} \d{4}$/)
    expect(body.message).toMatch(/^Hi Raf! This is Paolo/)
  })
})

describe("the leader's home screen", () => {
  it("opens on today's event, with the last one's numbers and who to greet", async () => {
    await asAdmin()
    const { status, body } = (await reply(await home())) as { status: number; body: HomeResponse }
    expect(status).toBe(200)
    expect(body.today).toBe(today)
    expect(body.focus).toMatchObject({ why: "today", event: { name: "Christmas Fellowship", attended: 6 } })
    expect(body.next?.name).toBe("New Year Fellowship")
    expect(body.last?.event.name).toBe("Worship Night")
    expect(body.last!.firstTimers + body.last!.returning).toBe(body.last!.event.attended)
    expect(body.birthdays.untilEvent).toBe("New Year Fellowship")
    expect(body.birthdays.people.length).toBeGreaterThan(2)
    expect(body.year.length).toBeGreaterThan(5)
    expect(body.checks.map((c) => c.id)).toEqual(expect.arrayContaining(["pins", "birthdays"]))
    // Birthdays without a year: a name plus a full birth date is what scammers want.
    expect(JSON.stringify(body.birthdays)).not.toMatch(/"(19|20[01])\d+-\d\d-\d\d/)
  })

  it("shows housekeeping to admins only", async () => {
    await asCore()
    expect(((await reply(await home())).body as HomeResponse).checks).toEqual([])
  })
})

describe("events", () => {
  it("can be added by a core leader, except a retreat", async () => {
    await asCore()
    const fellowship = { name: "February Fellowship", event_date: addDays(today, 60), start_time: "15:00", location: "CTJ Marikina" }
    const { status, body } = await reply(await createEvent(request("POST", fellowship)))
    expect(status).toBe(200)
    expect(body.event).toMatchObject({ phase: "upcoming", startTime: "15:00:00", location: "CTJ Marikina" })
    expect((await createEvent(request("POST", { ...fellowship, registration_mode: "retreat" }))).status).toBe(403)
  })

  it("refuses nonsense, in words", async () => {
    await asCore()
    for (const [bad, words] of [
      [{ name: " ", event_date: today }, /name/],
      [{ name: "X", event_date: "2026-02-31" }, /date/],
      [{ name: "X", event_date: today, start_time: "25:00" }, /time/],
    ] as const) {
      const { status, body } = await reply(await createEvent(request("POST", bad)))
      expect(status).toBe(400)
      expect(body.error).toMatch(words)
    }
  })

  it("that are over can only be changed by an admin", async () => {
    const past = await eventId("Worship Night")
    await asCore()
    expect((await editEvent(request("PATCH", { name: "Renamed" }), withId(past))).status).toBe(403)
    await asAdmin()
    expect((await editEvent(request("PATCH", { name: "Worship Night" }), withId(past))).status).toBe(200)
    expect((await editEvent(request("PATCH", { name: "X" }), withId(randomUUID()))).status).toBe(404)
  })

  it("count arrivals and sign-ups separately", async () => {
    await asCore()
    const { body } = await reply(await events())
    const retreat = body.events.find((e: { name: string }) => e.name === "Youth & YA Retreat")
    expect(retreat.registered).toBeGreaterThan(0)
    const [{ n }] = await app.sql<{ n: number }>("select count(*)::int as n from attendance where event_id = $1", [retreat.id])
    expect(retreat.attended + retreat.registered).toBe(n)
  })

  it("forget who said they'd come and didn't, once a fellowship is over", async () => {
    const memberId = await id("grace.atienza@example.com")
    const [past, next] = [await eventId("Worship Night"), await eventId("New Year Fellowship")]
    for (const event of [past, next]) {
      await app.sql("delete from attendance where member_id = $1 and event_id = $2", [memberId, event])
      await app.sql("insert into attendance (member_id, event_id, status) values ($1, $2, 'registered')", [memberId, event])
    }
    await asCore()
    const { body } = await reply(await events())
    const signedUp = (event: string) => body.events.find((e: { id: string }) => e.id === event).registered
    expect([signedUp(past), signedUp(next)]).toEqual([0, 1])

    const onList = async (event: string) =>
      JSON.stringify((await reply(await attendanceList(request("GET", undefined, { url: `/?eventId=${event}` })))).body).includes("Atienza")
    expect([await onList(past), await onList(next)]).toEqual([false, true])
    const inFile = async (event: string) =>
      (await (await exportList(request("GET", undefined, { url: `/?eventId=${event}` }))).text()).includes("Atienza")
    expect([await inFile(past), await inFile(next)]).toEqual([false, true])

    const their = (await reply(await person(request("GET"), withId(memberId)))).body
    expect(their.attendance.map((entry: { eventId: string }) => entry.eventId)).toEqual([next])
    await app.sql("delete from attendance where member_id = $1 and event_id = any($2)", [memberId, [past, next]])
  })

  it("take their baby photos with them when deleted", async () => {
    const retreat = await eventId("Youth & YA Retreat")
    const photos = await app.sql<{ p: string }>("select baby_photo_url as p from attendance where event_id = $1 and baby_photo_url is not null", [retreat])
    expect(photos.length).toBeGreaterThan(1)
    await asCore()
    expect((await deleteEvent(request("DELETE"), withId(retreat))).status).toBe(403)
    await asAdmin()
    // The photos can also go on their own, once the game has been played.
    const { body } = await reply(await deletePhotos(request("DELETE", undefined, { url: `/?eventId=${retreat}` })))
    expect(body.deleted).toBe(photos.length)
    for (const { p } of photos) expect(await app.hasPhoto(p)).toBe(false)
    expect((await deleteEvent(request("DELETE"), withId(retreat))).status).toBe(200)
  })
})

describe("marking someone for an event that has passed", () => {
  it("records that they came then, not today", async () => {
    await asCore()
    const memberId = await id("gabriel.lazaro@example.com")
    const event = await eventId("Kickoff Fellowship")
    await app.sql("delete from attendance where member_id = $1 and event_id = $2", [memberId, event])
    await mark(request("POST", { eventId: event, memberId }))
    const [row] = await app.sql(
      `select (a.attended_at at time zone 'Asia/Manila')::date::text as day, e.event_date::text
         from attendance a join events e on e.id = a.event_id where a.member_id = $1 and a.event_id = $2`,
      [memberId, event],
    )
    expect(row.day).toBe(row.event_date)
  })
})

describe("deleting a photo", () => {
  it("never takes one that belongs to someone else", async () => {
    await asAdmin()
    const retreat = (await app.sql<{ id: string }>(
      `insert into events (name, event_date, registration_mode) values ('Trap', $1, 'retreat') returning id`,
      [addDays(today, 5)],
    ))[0].id
    // Someone signs up naming another member's profile photo as their own baby photo.
    const [victim] = await app.sql<{ photo_url: string }>("select photo_url from members where photo_url like 'photo-demo-%' limit 1")
    const [row] = await app.sql<{ id: string }>(
      `insert into attendance (member_id, event_id, status, baby_photo_url) values ($1, $2, 'registered', $3) returning id`,
      [await id("sofia.manalo@example.com"), retreat, victim.photo_url],
    )
    expect((await cancelRegistration(request("DELETE", undefined, { url: `/?id=${row.id}` }))).status).toBe(200)
    expect(await app.hasPhoto(victim.photo_url)).toBe(true)
  })
})

describe("tidying up after the old app", () => {
  const birthdayOf = async (memberId: string) =>
    (await app.sql<{ birthdate: string }>("select birthdate::text from members where id = $1", [memberId]))[0].birthdate
  const left = async () => (await reply(await repairs())).body.birthdays as RepairsResponse["birthdays"]
  const settle = async (late: RepairsResponse["birthdays"]["people"]) => {
    const asShown = Object.fromEntries(late.map(({ memberId, birthdate }) => [memberId, birthdate]))
    return (await reply(await repair(request("POST", { action: "birthdays", late: asShown })))).body
  }

  it("moves the birthdays an admin picked, once, and leaves the rest", async () => {
    await asAdmin()
    // Gabriel's record was changed after the import, so it isn't assumed to be wrong.
    const [edited] = await app.sql<{ id: string; birthdate: string }>(
      `update members set updated_at = now() where email = 'gabriel.lazaro@example.com' returning id, birthdate::text`,
    )
    const before = await left()
    expect(before.count).toBeGreaterThan(3)
    expect(before.people.find((p) => p.memberId === edited.id)?.edited).toBe(true)
    const [right, ...late] = before.people.filter((p) => !p.edited)

    expect((await settle(late)).moved).toBe(late.length)
    expect(await birthdayOf(late[0].memberId)).toBe(addDays(late[0].birthdate, 1))
    expect(await birthdayOf(right.memberId)).toBe(right.birthdate)
    expect(await birthdayOf(edited.id)).toBe(edited.birthdate)
    expect(await left()).toEqual({ count: 0, people: [] })

    // The reply got lost, so they press it again. Nobody moves twice.
    expect((await settle(late)).moved).toBe(0)
    expect(await birthdayOf(late[0].memberId)).toBe(addDays(late[0].birthdate, 1))
  })

  it("still finds someone whose seminar or access was changed first", async () => {
    await asAdmin()
    const [{ id: memberId }] = await app.sql<{ id: string }>(
      "update members set privacy_consent_at = null, updated_at = created_at where email = 'alyssa.concepcion@example.com' returning id",
    )
    await changePerson(request("PATCH", { action: "setMilestone", milestone: "completed_grand_day", value: true }), withId(memberId))
    await changePerson(request("PATCH", { action: "resetPin" }), withId(memberId))
    expect((await reply(await repairs())).body.birthdays.count).toBe(1)
    await changePerson(request("PATCH", { action: "updateDetails", fields: { nickname: "Aly" } }), withId(memberId))
    expect((await reply(await repairs())).body.birthdays.count).toBe(0)
  })

  it("copies old photos into private storage, from Bubble's servers only", async () => {
    await asAdmin()
    const good = await id("grace.atienza@example.com")
    const bad = await id("noel.batungbakal@example.com")
    await app.sql("update members set photo_url = 'https://abc.cdn.bubble.io/f1/grace.jpg' where id = $1", [good])
    await app.sql("update members set photo_url = 'https://169.254.169.254/latest/meta-data' where id = $1", [bad])
    const real = globalThis.fetch
    const fetched: string[] = []
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.startsWith("http://127.0.0.1")) return real(input, init)
      fetched.push(url)
      return new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]))
    })
    try {
      expect((await reply(await repair(request("POST", { action: "photos" })))).body).toEqual({ done: 1, failed: [] })
    } finally {
      vi.unstubAllGlobals()
    }
    expect(fetched).toEqual(["https://abc.cdn.bubble.io/f1/grace.jpg"])
    const [{ photo_url }] = await app.sql("select photo_url from members where id = $1", [good])
    expect(photo_url).toMatch(/^photo-\d+-\w+\.jpg$/)
    expect(await app.hasPhoto(photo_url)).toBe(true)
  })
})

describe("a person's record", () => {
  it("can be completed by a core leader, but not renamed", async () => {
    await asCore()
    const memberId = await id("ezekiel.tan@example.com")
    const change = (body: unknown) => changePerson(request("PATCH", body), withId(memberId))
    expect((await change({ action: "setMilestone", milestone: "completed_fresh_start", value: true })).status).toBe(200)
    expect((await change({ action: "setMilestone", milestone: "is_admin", value: true })).status).toBe(400)
    expect((await change({ action: "toggleCore", value: true })).status).toBe(403)
    await change({ action: "updateDetails", fields: { nickname: "Zekie", first_name: "Renamed", contact_number: "0917 000 1111" } })
    const [row] = await app.sql("select first_name, nickname, contact_number, completed_fresh_start, is_admin from members where id = $1", [memberId])
    expect(row).toEqual({ first_name: "Ezekiel", nickname: "Zekie", contact_number: "0917 000 1111", completed_fresh_start: true, is_admin: false })
  })

  it("has its email put right by an admin only, and never to someone else's", async () => {
    const memberId = await id("ezekiel.tan@example.com")
    const change = async (email: string) =>
      (await changePerson(request("PATCH", { action: "updateDetails", fields: { email, ministry_involvements: "Ushering" } }), withId(memberId))).status
    const saved = async () => (await app.sql<{ email: string }>("select email from members where id = $1", [memberId]))[0].email
    await asCore()
    // The rest of what a core leader sent is saved. The email isn't theirs to change.
    expect(await change("someone.else@example.com")).toBe(200)
    expect(await saved()).toBe("ezekiel.tan@example.com")
    await asAdmin()
    expect(await change("Hannah.Pascual@example.com")).toBe(409)
    expect(await change("not an email")).toBe(400)
    expect(await change(" Zeke.Tan@Example.com ")).toBe(200)
    expect(await saved()).toBe("zeke.tan@example.com")
    const { body } = await reply(await readLog())
    expect(body.entries[0]).toMatchObject({ action: "change_email" })
    await app.sql("update members set email = 'ezekiel.tan@example.com' where id = $1", [memberId])
  })

  it("shows the parent's number from their last retreat when the profile has none", async () => {
    await asCore()
    const memberId = await id("grace.atienza@example.com")
    const [retreat] = await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode) values ('Camp', $1, 'retreat') returning id",
      [addDays(today, 40)],
    )
    await app.sql(
      "insert into attendance (member_id, event_id, status, guardian_name, guardian_contact) values ($1, $2, 'registered', 'Tita Cora', '09175550000')",
      [memberId, retreat.id],
    )
    const { body } = await reply(await person(request("GET"), withId(memberId)))
    expect(body.signUpGuardian).toEqual({ name: "Tita Cora", number: "09175550000" })
    await app.sql("delete from events where id = $1", [retreat.id])
  })

  it("turns a returning guest into a member who can check in by email", async () => {
    await asCore()
    const [guest] = await app.sql<{ id: string }>("select id from members where is_guest and first_name = 'Jomar'")
    const change = (email: string) => changePerson(request("PATCH", { action: "makeMember", email }), withId(guest.id))
    expect((await change("hannah.pascual@example.com")).status).toBe(409)
    expect((await change("Jomar.Reyes@Example.com")).status).toBe(200)
    const [row] = await app.sql("select email, is_guest from members where id = $1", [guest.id])
    expect(row).toEqual({ email: "jomar.reyes@example.com", is_guest: false })
  })

  it("says who came and who only signed up", async () => {
    await asCore()
    const { body } = await reply(await person(request("GET"), withId(await id("hannah.pascual@example.com"))))
    expect(body.member).not.toHaveProperty("pin")
    expect(body.steps).toBe(body.attendance.filter((a: { state: string }) => a.state === "attended").length)
    expect(body.year.length).toBeGreaterThan(5)
  })

  it("gives a new leader who never chose a PIN one they can sign in with", async () => {
    await asAdmin()
    const memberId = await id("sofia.manalo@example.com")
    const { body } = await reply(await changePerson(request("PATCH", { action: "toggleCore", value: true }), withId(memberId)))
    expect(body.pin).toMatch(/^\d{6}$/)
    expect((await login(request("POST", { email: "sofia.manalo@example.com", pin: body.pin }))).status).toBe(200)
  })
})

describe("recording a seminar for everyone who was there", () => {
  it("switches it on for people on the list, and never off for anyone", async () => {
    await asCore()
    const event = await eventId("Barkada Night")
    const there = await app.sql<{ id: string; completed_freedom_day: boolean }>(
      `select m.id, m.completed_freedom_day from members m join attendance a on a.member_id = m.id
        where a.event_id = $1 and a.status = 'attended'`,
      [event],
    )
    const outsider = await id("noel.batungbakal@example.com")
    const { status, body } = await reply(
      await recordSeminar(
        request("POST", { seminar: "completed_freedom_day", memberIds: [...there.map((m) => m.id), outsider] }),
        withId(event),
      ),
    )
    expect(status).toBe(200)
    expect(body.recorded).toBe(there.filter((m) => !m.completed_freedom_day).length)
    const after = await app.sql<{ id: string; completed_freedom_day: boolean }>(
      "select id, completed_freedom_day from members where id = any($1)",
      [[...there.map((m) => m.id), outsider]],
    )
    expect(after.find((m) => m.id === outsider)?.completed_freedom_day).toBe(false)
    expect(after.filter((m) => m.id !== outsider).every((m) => m.completed_freedom_day)).toBe(true)
  })

  it("only takes a seminar, not any column someone names", async () => {
    await asCore()
    const event = await eventId("Barkada Night")
    const memberId = await id("hannah.pascual@example.com")
    for (const seminar of ["is_admin", "baptized_in_water", undefined]) {
      expect((await recordSeminar(request("POST", { seminar, memberIds: [memberId] }), withId(event))).status).toBe(400)
    }
  })
})

describe("the log", () => {
  it("shows admins who did what, by name, and nobody else", async () => {
    await asAdmin()
    await changePerson(request("PATCH", { action: "toggleCore", value: true }), withId(await id("sofia.manalo@example.com")))
    const { body } = await reply(await readLog())
    expect(body.enabled).toBe(true)
    expect(body.entries[0]).toMatchObject({ by: "Andrea Villanueva", action: "grant_core", person: "Sofia Manalo", event: null })
    clearCookies()
    await asCore()
    expect((await readLog()).status).toBe(403)
  })
})
