import { randomUUID } from "node:crypto"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, reply, request, startApp, withId } from "./app"
import type { DoorPerson } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { rememberedIds } from "@/lib/people-cookie"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as undo, GET as door, POST as mark } from "@/app/api/admin/checkin/route"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { DELETE as reopen, POST as closeDoor } from "@/app/api/admin/events/[id]/door/route"
import { GET as recap } from "@/app/api/admin/events/[id]/recap/route"
import { POST as lookup } from "@/app/api/attend/lookup/route"
import { POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as register } from "@/app/api/attend/register/route"
import { POST as going } from "@/app/api/attend/going/route"
import { DELETE as forget } from "@/app/api/attend/remember/route"
import { PATCH as fixRetreat, POST as retreatSignUp } from "@/app/api/attend/retreat-register/route"

const app = startApp()
const today = manilaDay()

const id = async (email: string) =>
  (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const eventNamed = async (name: string) =>
  (await app.sql<{ id: string }>("select id from events where name = $1", [name]))[0].id
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const doorList = async (eventId: string) => {
  const { body } = await reply(await door(request("GET", undefined, { url: `/?eventId=${eventId}` })))
  return body as { people: DoorPerson[]; event: { attended: number; registered: number } }
}
const stateOf = async (memberId: string, eventId: string) =>
  (await app.sql<{ status: string }>("select status from attendance where member_id = $1 and event_id = $2", [memberId, eventId]))[0]
    ?.status ?? "none"

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("the door list at an ordinary fellowship", () => {
  it("has everyone on file, not only those already checked in", async () => {
    await asCore()
    const { people, event } = await doorList(app.todayEventId)
    expect(event.attended).toBe(6)
    expect(people.length).toBeGreaterThan(40)
    expect(people.find((p) => p.firstName === "Kyla")).toMatchObject({ state: "none", group: "youth" })
  })

  it("sends names only", async () => {
    await asCore()
    const [{ contact_number, email }] = await app.sql("select contact_number, email from members where first_name = 'Kyla'")
    const text = JSON.stringify(await doorList(app.todayEventId))
    expect(text).not.toContain(contact_number)
    expect(text).not.toContain(email)
    expect(text).not.toMatch(/birthdate|address/)
  })

  it("keeps the time someone was really tapped in, if the tap had to wait for signal", async () => {
    await asCore()
    const memberId = await id("sofia.manalo@example.com")
    const send = async (tappedAt: string) =>
      (await reply(await mark(request("POST", { eventId: app.todayEventId, memberId, tappedAt })))).body as { attendanceId: string; attendedAt: string }
    const tapped = new Date(Date.now() - 25 * 60_000).toISOString()
    const saved = await send(tapped)
    expect(saved.attendedAt).toBe(tapped)
    await undo(request("DELETE", undefined, { url: `/?attendanceId=${saved.attendanceId}` }))
    // A phone with the wrong date doesn't get to rewrite the record.
    const wrong = await send("2031-01-01T00:00:00.000Z")
    expect(Math.abs(new Date(wrong.attendedAt).getTime() - Date.now())).toBeLessThan(5000)
    await undo(request("DELETE", undefined, { url: `/?attendanceId=${wrong.attendanceId}` }))
  })

  it("refreshes with who is in, and nothing a phone would have to download again", async () => {
    await asCore()
    const { body } = await reply(await door(request("GET", undefined, { url: `/?eventId=${app.todayEventId}&light=1` })))
    expect(body.marks).toHaveLength(6)
    expect(Object.keys(body.marks[0]).sort()).toEqual(["attendanceId", "attendedAt", "memberId", "state"])
  })

  it("checks in someone who never signed up, with one tap", async () => {
    await asCore()
    const memberId = await id("kyla.evangelista@example.com")
    const { status, body } = await reply(await mark(request("POST", { eventId: app.todayEventId, memberId })))
    expect(status).toBe(200)
    expect(body.already).toBe(false)
    expect(await stateOf(memberId, app.todayEventId)).toBe("attended")
  })

  it("says so when another leader already tapped them in", async () => {
    await asCore()
    const memberId = await id("kyla.evangelista@example.com")
    const { body } = await reply(await mark(request("POST", { eventId: app.todayEventId, memberId })))
    expect(body).toMatchObject({ ok: true, already: true })
    expect(new Date(body.attendedAt).getTime()).toBeLessThanOrEqual(Date.now())
  })

  it("survives five taps at once without a double record", async () => {
    await asCore()
    const memberId = await id("ezekiel.tan@example.com")
    const replies = await Promise.all(
      Array.from({ length: 5 }, () => mark(request("POST", { eventId: app.todayEventId, memberId }))),
    )
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200, 200])
    const rows = await app.sql("select 1 from attendance where member_id = $1 and event_id = $2", [memberId, app.todayEventId])
    expect(rows).toHaveLength(1)
  })

  it("undoes a mis-tap completely, so they can still check themselves in", async () => {
    await asCore()
    const memberId = await id("gabriel.lazaro@example.com")
    const { body } = await reply(await mark(request("POST", { eventId: app.todayEventId, memberId })))
    const url = `/?attendanceId=${body.attendanceId}&attendedAt=${encodeURIComponent(body.attendedAt)}`
    expect((await reply(await undo(request("DELETE", undefined, { url })))).body).toEqual({ ok: true, state: "none" })
    expect(await stateOf(memberId, app.todayEventId)).toBe("none")

    const again = await reply(await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] })))
    expect(again.body.passes[0].already).toBe(false)
  })

  it("won't undo a mark another leader made since", async () => {
    await asCore()
    const memberId = await id("gabriel.lazaro@example.com")
    const [{ id: attendanceId }] = await app.sql("select id from attendance where member_id = $1 and event_id = $2", [
      memberId,
      app.todayEventId,
    ])
    const url = `/?attendanceId=${attendanceId}&attendedAt=${encodeURIComponent("2026-01-01T00:00:00Z")}`
    expect((await undo(request("DELETE", undefined, { url }))).status).toBe(409)
    expect(await stateOf(memberId, app.todayEventId)).toBe("attended")
  })

  it("is closed to anyone who isn't a leader", async () => {
    expect((await door(request("GET", undefined, { url: `/?eventId=${app.todayEventId}` }))).status).toBe(403)
    expect((await mark(request("POST", { eventId: app.todayEventId, memberId: randomUUID() }))).status).toBe(403)
  })
})

describe("a new face at the door", () => {
  const face = (over: Record<string, unknown> = {}) => ({
    eventId: app.todayEventId,
    clientId: randomUUID(),
    member: { first_name: "Rowena", last_name: "Tiglao", contact_number: "0917 888 1234" },
    invitedBy: "Bea",
    ...over,
  })

  it("needs only a name, and is checked in", async () => {
    await asCore()
    const { status, body } = await reply(await newFace(request("POST", face())))
    expect(status).toBe(200)
    expect(await stateOf(body.memberId, app.todayEventId)).toBe("attended")
    const [row] = await app.sql("select is_guest, invited_by from members where id = $1", [body.memberId])
    expect(row).toEqual({ is_guest: true, invited_by: "Bea" })
    const isNew = (await doorList(app.todayEventId)).people.filter((p) => p.isNew).map((p) => p.memberId)
    expect(isNew).toContain(body.memberId)
  })

  it("doesn't make two of someone when the first reply was lost", async () => {
    await asCore()
    const form = face({ member: { first_name: "Dodong", last_name: "Alvar" } })
    const first = await reply(await newFace(request("POST", form)))
    const second = await reply(await newFace(request("POST", form)))
    expect(second.status).toBe(200)
    expect(second.body.memberId).toBe(first.body.memberId)
  })

  it("asks before adding someone who may already be on file", async () => {
    await asCore()
    const again = face({ member: { first_name: "ROWENA", last_name: "tiglao" } })
    const { status, body } = await reply(await newFace(request("POST", again)))
    expect(status).toBe(409)
    expect(body.code).toBe("MAYBE_SAME")
    expect(body.people[0]).toMatchObject({ name: "Rowena Tiglao", lastSeen: { name: "Christmas Fellowship" } })
    expect((await newFace(request("POST", { ...again, sure: true }))).status).toBe(200)
  })
})

describe("checking yourself in", () => {
  it("finds you by email or by mobile, however it's typed", async () => {
    const [{ contact_number }] = await app.sql("select contact_number from members where email = 'hannah.pascual@example.com'")
    const byEmail = await reply(await lookup(request("POST", { query: " Hannah.Pascual@Example.com " })))
    const byMobile = await reply(await lookup(request("POST", { query: `+63 ${contact_number.slice(1, 4)}-${contact_number.slice(4)}` })))
    expect(byEmail.body.people[0]).toMatchObject({ firstName: "Hannah", lastInitial: "P." })
    expect(byMobile.body.people[0].id).toBe(byEmail.body.people[0].id)
  })

  it("tells whoever is asking a first name and an initial, nothing more", async () => {
    const { body } = await reply(await lookup(request("POST", { query: "hannah.pascual@example.com", eventId: app.todayEventId })))
    expect(Object.keys(body.people[0]).sort()).toEqual(["arrival", "attendedAt", "core", "firstName", "id", "lastInitial", "state"])
    expect(JSON.stringify(body)).not.toMatch(/Pascual|\.svg|storage/)
  })

  it("lets a full room through one Wi-Fi, and stops someone testing emails", async () => {
    const ip = "203.0.113.7"
    for (let i = 0; i < 60; i++) {
      expect((await lookup(request("POST", { query: "hannah.pascual@example.com" }, { ip }))).status).toBe(200)
    }
    const guesses: number[] = []
    for (let i = 0; i < 32; i++) guesses.push((await lookup(request("POST", { query: `guess${i}@example.com` }, { ip }))).status)
    expect(guesses.at(-1)).toBe(429)
    // And then real emails too, or the 429 itself would say which are real.
    expect((await lookup(request("POST", { query: "hannah.pascual@example.com" }, { ip }))).status).toBe(429)
  })

  it("gives you a pass, and the same one if you tap twice", async () => {
    const memberId = await id("sofia.manalo@example.com")
    const first = await reply(await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] })))
    expect(first.status).toBe(200)
    expect(first.body.event.name).toBe("Christmas Fellowship")
    expect(first.body.passes[0]).toMatchObject({ firstName: "Sofia", already: false, group: "youth" })
    expect(first.body.passes[0].arrival).toBeGreaterThan(6)
    const second = await reply(await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] })))
    expect(second.body.passes[0].already).toBe(true)
    expect(new Date(second.body.passes[0].attendedAt)).toEqual(new Date(first.body.passes[0].attendedAt))
  })

  it("refuses last month's code, next month's, and the retreat's", async () => {
    const memberId = await id("carl.dimaculangan@example.com")
    for (const [name, words] of [
      ["Worship Night", /was on/],
      ["New Year Fellowship", /Check in when you get there/],
      ["Youth & YA Retreat", /own sign-up/],
    ] as const) {
      const eventId = await eventNamed(name)
      const { status, body } = await reply(await checkIn(request("POST", { eventId, memberIds: [memberId] })))
      expect(status, name).toBe(409)
      expect(body.error).toMatch(words)
    }
  })

  it("remembers you on this phone only if you say yes, and forgets when asked", async () => {
    const memberId = await id("louise.panganiban@example.com")
    await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId] }))
    expect(cookieValue("ctj_people")).toBeUndefined()
    await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [memberId], remember: true }))
    expect(await rememberedIds()).toEqual([memberId])
    // Signed ids and nothing else: no name, no email.
    const payload = Buffer.from(cookieValue("ctj_people")!.split(".")[0], "base64url").toString()
    expect(payload).toBe(memberId)
    await forget(request("DELETE", undefined, { url: `/?memberId=${memberId}` }))
    expect(await rememberedIds()).toEqual([])
  })
})

describe("the first-timer card", () => {
  const card = (over: Record<string, unknown> = {}) => ({
    eventId: app.todayEventId,
    clientId: randomUUID(),
    member: { first_name: "Mayumi", last_name: "Dizon", birthdate: "2001-05-05", contact_number: "09178887777" },
    privacyConsent: true,
    ...over,
  })

  it("checks in a guest without an email, and recognises them next time", async () => {
    const first = await reply(await register(request("POST", card())))
    expect(first.status).toBe(200)
    expect(first.body.passes[0]).toMatchObject({ firstName: "Mayumi", firstTime: true })
    // The leader at the door can see it's their first time.
    await asCore()
    const tagged = (await doorList(app.todayEventId)).people.filter((p) => p.isNew).map((p) => p.firstName)
    expect(tagged).toContain("Mayumi")
    expect(tagged).not.toContain("Grace") // on file for months, never on a list
    clearCookies()
    // A month later, another form, the same person.
    await app.sql("delete from attendance where member_id = $1", [first.body.passes[0].memberId])
    const later = await reply(await register(request("POST", card({ member: { first_name: "mayumi", last_name: "Dizon", birthdate: "2001-05-05", contact_number: "+63 917 888 7777" } }))))
    expect(later.body.passes[0].memberId).toBe(first.body.passes[0].memberId)
  })

  it("doesn't make a second record for someone who typed a new email", async () => {
    const memberId = await id("hannah.pascual@example.com")
    const [{ contact_number }] = await app.sql<{ contact_number: string }>("select contact_number from members where id = $1", [memberId])
    const { body } = await reply(
      await register(
        request("POST", card({ email: "hannah.new@example.com", member: { first_name: "Hannah", last_name: "Pascual", birthdate: "2000-01-01", contact_number } })),
      ),
    )
    expect(body.known).toBe(true)
    expect(body.passes[0].memberId).toBe(memberId)
    // Knowing a number isn't enough to change the email on file.
    const [{ email }] = await app.sql("select email from members where id = $1", [memberId])
    expect(email).toBe("hannah.pascual@example.com")
  })

  it("needs a parent's say-so from anyone under 18", async () => {
    const minor = card({ member: { first_name: "Totoy", last_name: "Bata", birthdate: addDays(today, -365 * 13) } })
    const { status, body } = await reply(await register(request("POST", minor)))
    expect(status).toBe(400)
    expect(body.error).toMatch(/parent or guardian/)
    expect((await register(request("POST", { ...minor, guardianConsent: true }))).status).toBe(200)
  })

  it("never grants access, whatever is sent", async () => {
    const { body } = await reply(
      await register(
        request("POST", card({ email: "sneaky@example.com", member: { first_name: "S", last_name: "N", birthdate: "2000-01-01", is_admin: true, is_youth_ya_core: true } })),
      ),
    )
    const [row] = await app.sql("select is_admin, is_youth_ya_core, is_guest from members where id = $1", [body.passes[0].memberId])
    expect(row).toEqual({ is_admin: false, is_youth_ya_core: false, is_guest: false })
  })

  it("explains a taken email, without saying whose", async () => {
    const stranger = { first_name: "Ligaya", last_name: "Mercado", birthdate: "2001-05-05", contact_number: "0918 222 3333" }
    const { status, body } = await reply(await register(request("POST", card({ email: "hannah.pascual@example.com", member: stranger }))))
    expect(status).toBe(409)
    expect(body.field).toBe("email")
    expect(JSON.stringify(body)).not.toContain("Hannah")
  })
})

describe("the retreat", () => {
  let retreat = ""
  beforeAll(async () => {
    const [row] = await app.sql<{ id: string }>(
      `insert into events (name, event_date, registration_mode) values ('Next Retreat', $1, 'retreat') returning id`,
      [addDays(today, 20)],
    )
    retreat = row.id
  })
  const answers = (over: Record<string, unknown> = {}) => ({
    birthdate: "2009-06-01",
    category: "youth",
    is_core: false,
    guardian_name: "Nanay",
    guardian_contact: "09181234567",
    ...over,
  })

  it("keeps sign-ups and arrivals apart", async () => {
    const memberId = await id("denise.aguinaldo@example.com")
    const [{ birthdate }] = await app.sql("select birthdate::text from members where id = $1", [memberId])
    const { status } = await reply(await retreatSignUp(request("POST", { eventId: retreat, memberId, privacyConsent: true, guardianConsent: true, retreat: answers({ birthdate }) })))
    expect(status).toBe(200)
    await asCore()
    const list = await doorList(retreat)
    expect(list.event).toMatchObject({ attended: 0, registered: 1 })
    expect(list.people).toHaveLength(1)
    expect(list.people[0]).toMatchObject({ state: "registered", retreat: { hasGuardian: true } })
  })

  it("goes back to signed up, with every answer kept, when a mark is undone", async () => {
    await asCore()
    const [person] = (await doorList(retreat)).people
    await mark(request("POST", { attendanceId: person.attendanceId }))
    const { body } = await reply(await undo(request("DELETE", undefined, { url: `/?attendanceId=${person.attendanceId}` })))
    expect(body.state).toBe("registered")
    const [row] = await app.sql("select guardian_name, status, attended_at from attendance where id = $1", [person.attendanceId])
    expect(row).toEqual({ guardian_name: "Nanay", status: "registered", attended_at: null })
  })

  it("won't let someone who only knows an email change who we call in an emergency", async () => {
    const memberId = await id("denise.aguinaldo@example.com")
    const { status } = await reply(
      await fixRetreat(request("PATCH", { eventId: retreat, memberId, retreat: answers({ birthdate: "2000-01-01", guardian_contact: "09990000000" }) })),
    )
    expect(status).toBe(403)
    // Nor keep guessing birthdays, from however many addresses.
    let last = 0
    for (let i = 1; i <= 7; i++) {
      const guess = answers({ birthdate: `2001-01-0${i}`, guardian_contact: "09990000000" })
      last = (await fixRetreat(request("PATCH", { eventId: retreat, memberId, retreat: guess }, { ip: `198.51.100.${i}` }))).status
    }
    expect(last).toBe(429)
  })

  it("checks the birthday on the sign-up when the profile has none", async () => {
    const memberId = await id("grace.atienza@example.com")
    await retreatSignUp(request("POST", { eventId: retreat, memberId, privacyConsent: true, guardianConsent: true, retreat: answers({ birthdate: "2010-04-02" }) }))
    const change = (birthdate: string) =>
      fixRetreat(request("PATCH", { eventId: retreat, memberId, retreat: answers({ birthdate, guardian_contact: "09990000000" }) }))
    expect((await change("2010-04-09")).status).toBe(403)
    expect((await change("2010-04-02")).status).toBe(200)
  })

  it("deletes a childhood photo from storage when they swap it for another", async () => {
    const memberId = await id("angelica.fajardo@example.com")
    const [{ birthdate }] = await app.sql("select birthdate::text from members where id = $1", [memberId])
    const photos = (await app.sql<{ p: string }>("select baby_photo_url as p from attendance where baby_photo_url is not null limit 2")).map(({ p }) => p)
    // Give them two photos nobody else is using.
    await app.sql("update attendance set baby_photo_url = null where baby_photo_url = any($1)", [photos])
    const ya = (photo: string) => answers({ birthdate, category: "ya", baby_photo_url: photo, guardian_name: "", guardian_contact: "" })
    expect((await retreatSignUp(request("POST", { eventId: retreat, memberId, privacyConsent: true, retreat: ya(photos[0]) }))).status).toBe(200)
    expect((await fixRetreat(request("PATCH", { eventId: retreat, memberId, retreat: ya(photos[1]) }))).status).toBe(200)
    expect([await app.hasPhoto(photos[0]), await app.hasPhoto(photos[1])]).toEqual([false, true])
  })

  it("takes walk-ins only from a leader's phone", async () => {
    const memberId = await id("hannah.pascual@example.com")
    const [{ birthdate }] = await app.sql("select birthdate::text from members where id = $1", [memberId])
    const walkIn = { eventId: retreat, memberId, walkIn: true, privacyConsent: true, guardianConsent: true, retreat: answers({ birthdate }) }
    expect((await retreatSignUp(request("POST", walkIn))).status).toBe(403)
    await asCore()
    expect((await retreatSignUp(request("POST", walkIn))).status).toBe(200)
    expect(await stateOf(memberId, retreat)).toBe("attended")
  })

  it("counts ages on the day of the retreat", async () => {
    // Turns 12 the day before the retreat, still 11 today.
    const birthdate = `${Number(addDays(today, 19).slice(0, 4)) - 12}${addDays(today, 19).slice(4)}`
    const { status } = await reply(
      await retreatSignUp(
        request("POST", {
          eventId: retreat,
          clientId: randomUUID(),
          email: "almost.twelve@example.com",
          privacyConsent: true,
          guardianConsent: true,
          member: { first_name: "Almost", last_name: "Twelve", birthdate },
          retreat: answers({ birthdate }),
        }),
      ),
    )
    expect(status).toBe(200)
    const [row] = await app.sql("select a.birthdate::text from attendance a join members m on m.id = a.member_id where m.email = 'almost.twelve@example.com'")
    expect(row.birthdate).toBe(birthdate)
  })
})

describe("closing the door", () => {
  it("keeps the headcount, and says whether the list can be trusted", async () => {
    await asCore()
    const { event } = await doorList(app.todayEventId)
    expect((await reply(await closeDoor(request("POST", { headcount: event.attended + 1 }), withId(app.todayEventId)))).body).toEqual({ ok: true, saved: true })
    const { body } = await reply(await recap(request("GET"), withId(app.todayEventId)))
    expect(body.event).toMatchObject({ headcount: event.attended + 1, complete: true, doorClosedBy: "Paolo" })
    expect(body.firstTimers.map((p: { firstName: string }) => p.firstName)).toContain("Rowena")
    expect(body.youth + body.ya + body.kids + body.noBirthday).toBe(body.event.attended)
    // Not the retreat that comes before it: that isn't for everybody.
    expect(body.next.name).toBe("New Year Fellowship")
    await reopen(request("DELETE"), withId(app.todayEventId))
    expect((await reply(await recap(request("GET"), withId(app.todayEventId)))).body.event.headcount).toBeNull()
  })

  it("wants a real number", async () => {
    await asCore()
    for (const headcount of [-1, 2.5, "ten", undefined, 99999]) {
      expect((await closeDoor(request("POST", { headcount }), withId(app.todayEventId))).status).toBe(400)
    }
  })
})

describe("I'm coming", () => {
  const soon = async () =>
    (await app.sql<{ id: string }>("select id from events where name = 'New Year Fellowship'"))[0].id

  it("puts them on the list as signed up, not as having come, and takes them off again", async () => {
    const event = await soon()
    const memberId = await id("vince.alcantara@example.com")
    const say = (yes: boolean) => going(request("POST", { eventId: event, memberIds: [memberId], going: yes }))
    expect((await say(true)).status).toBe(200)
    expect((await say(true)).status).toBe(200) // twice is fine
    expect(await stateOf(memberId, event)).toBe("registered")
    await asCore()
    const { event: shown } = await doorList(event)
    expect(shown).toMatchObject({ attended: 0, registered: 1 })
    expect((await say(false)).status).toBe(200)
    expect(await stateOf(memberId, event)).toBe("none")
  })

  it("can't be used to take back a real check-in, or for a retreat or tonight", async () => {
    const memberId = await id("vince.alcantara@example.com")
    const [retreat] = await app.sql<{ id: string }>("select id from events where registration_mode = 'retreat' limit 1")
    for (const event of [app.todayEventId, retreat.id]) {
      expect((await going(request("POST", { eventId: event, memberIds: [memberId], going: false }))).status).toBe(409)
    }
  })

  it("goes back to signed up when a mark at the door is undone", async () => {
    const memberId = await id("vince.alcantara@example.com")
    await app.sql(
      "insert into attendance (member_id, event_id, status, checked_in_at) values ($1, $2, 'registered', now() - interval '3 days') on conflict do nothing",
      [memberId, app.todayEventId],
    )
    await asCore()
    const { body } = await reply(await mark(request("POST", { eventId: app.todayEventId, memberId })))
    const undone = await reply(await undo(request("DELETE", undefined, { url: `/?attendanceId=${body.attendanceId}` })))
    expect(undone.body.state).toBe("registered")
  })
})
