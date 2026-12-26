import { randomUUID } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, reply, request, startApp, withId } from "./app"
import { SESSION_COOKIE } from "@/lib/admin-session"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { PATCH as changeNames } from "@/app/api/admin/disciples/names/route"
import { POST as invite } from "@/app/api/admin/invite/route"
import { GET as readLog } from "@/app/api/admin/log/route"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { GET as people, POST as addToLifeline } from "@/app/api/admin/members/route"
import { PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { PUT as saveProfile } from "@/app/api/attend/profile/route"
import { POST as register } from "@/app/api/attend/register/route"
import { POST as signUpForRetreat } from "@/app/api/attend/retreat-register/route"

/**
 * A leader signs in with a code sent to their email. So whoever can change that
 * email can open every child's address and their parents' numbers, and only an
 * admin may: this goes through every way there is to write one.
 */
const app = startApp()
const ATTACKER = "attacker@example.com"
const PAOLO = "core@example.com"

const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const asBea = () => login(request("POST", { email: "bea.santiago@example.com", pin: "8642" }))
const idOf = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const rowOf = async (id: string) =>
  (await app.sql<{ email: string; is_guest: boolean; nickname: string | null }>("select email, is_guest, nickname from members where id = $1", [id]))[0]
const patch = async (id: string, body: object) => reply(await changePerson(request("PATCH", body), withId(id)))
const lastLogged = async () => (await app.sql<{ action: string; subject_id: string }>("select action, subject_id from leader_log order by created_at desc, id limit 1"))[0]

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await app.sql("update members set email = $1 where first_name = 'Paolo' and last_name = 'Marasigan'", [PAOLO])
  await app.sql("delete from members where email = $1", [ATTACKER])
})

/** Someone new, on a card with no email, whom an admin made a leader afterwards. The old app allowed that, and never asked for an email. */
async function guestLeader(firstName: string, send: (clientId: string, email: string) => Promise<Response>) {
  const clientId = randomUUID()
  expect((await send(clientId, "")).status).toBe(200)
  const [{ id }] = await app.sql<{ id: string }>("update members set is_youth_ya_core = true where first_name = $1 and is_guest returning id", [firstName])
  return { id, clientId, before: await rowOf(id) }
}

const card = (firstName: string) => (clientId: string, email: string) =>
  register(
    request("POST", {
      eventId: app.todayEventId,
      clientId,
      email,
      member: { first_name: firstName, last_name: "Ligaya", birthdate: "2000-05-01", contact_number: "0917 555 0101" },
      privacyConsent: true,
    }),
  )

describe("a core leader", () => {
  it("can't change another leader's email, alone or among other details", async () => {
    await asBea()
    const paolo = await idOf(PAOLO)
    expect((await patch(paolo, { action: "updateDetails", fields: { email: ATTACKER } })).status).toBe(400)
    expect((await patch(paolo, { action: "updateDetails", fields: { nickname: "Pao", email: ATTACKER } })).status).toBe(200)
    expect(await rowOf(paolo)).toEqual({ email: PAOLO, is_guest: false, nickname: "Pao" })
  })

  it("can't change their own", async () => {
    await asBea()
    const bea = await idOf("bea.santiago@example.com")
    await patch(bea, { action: "updateDetails", fields: { email: ATTACKER } })
    expect((await rowOf(bea)).email).toBe("bea.santiago@example.com")
  })

  it("can't give one to a leader who is on file as a guest", async () => {
    const { id, before } = await guestLeader("Amihan", card("Amihan"))
    await asBea()
    expect(await patch(id, { action: "makeMember", email: ATTACKER })).toMatchObject({ status: 403, body: { error: expect.stringContaining("only an admin") } })
    // Nor can they say somebody who has an email is a guest.
    expect((await patch(await idOf(PAOLO), { action: "makeMember", email: ATTACKER })).status).toBe(409)
    expect(await rowOf(id)).toEqual(before)
  })

  it("can't slip one in with a new face at the door, or somebody new at a Lifeline", async () => {
    await asBea()
    const { id, clientId, before } = await guestLeader("Bituin", async (clientId) =>
      newFace(request("POST", { eventId: app.todayEventId, clientId, member: { first_name: "Bituin", last_name: "Ligaya" } })),
    )
    const member = { first_name: "Bituin", last_name: "Ligaya", email: ATTACKER }
    expect((await newFace(request("POST", { eventId: app.todayEventId, clientId, email: ATTACKER, member }))).status).toBe(200)
    const [{ id: lifelineId }] = await app.sql<{ id: string }>("select id from lifelines limit 1")
    expect((await addToLifeline(request("POST", { lifelineId, clientId, email: ATTACKER, member }))).status).toBe(200)
    expect(await rowOf(id)).toEqual(before)
  })

  it("can't slip one in with somebody new who was at a meeting, or with somebody who only says they're new", async () => {
    await asBea()
    const [{ id: lifelineId }] = await app.sql<{ id: string }>("select lifeline_id as id from lifeline_people where member_id = $1 and role = 'leader'", [await idOf("bea.santiago@example.com")])
    await app.sql("delete from meetups where lifeline_id = $1", [lifelineId])
    const meeting = { id: randomUUID(), day: manilaDay(), lifelineId }
    const were = async (who: string, more: object = {}) =>
      weMet(request("POST", { ...meeting, ...more, people: [who], newcomers: [{ id: who, first_name: "Luningning", last_name: "Ligaya", email: ATTACKER, is_admin: true }] }))
    const { id, clientId } = await guestLeader("Luningning", (clientId) => were(clientId))
    expect(await rowOf(id)).toEqual({ email: `guest-${clientId}@guest.local`, is_guest: true, nickname: null })
    expect(await app.sql("select is_admin from members where id = $1", [id])).toEqual([{ is_admin: false }])

    // An admin gives her the email she signs in with. The meeting is sent once more, because its reply got lost.
    await app.sql("update members set email = 'luningning@example.com', is_guest = false where id = $1", [id])
    const paolo = await idOf(PAOLO)
    const before = [await rowOf(id), await rowOf(paolo)]
    expect((await were(clientId)).status).toBe(200)
    expect((await were(paolo, { id: randomUUID(), day: addDays(manilaDay(), -1) })).status).toBe(200)
    expect([await rowOf(id), await rowOf(paolo)]).toEqual(before)
    expect(await app.sql("select 1 from members where email = $1", [ATTACKER])).toEqual([])
  })

  it("can't put one where a name was typed", async () => {
    await asBea()
    const paolo = await idOf(PAOLO)
    const before = await rowOf(paolo)
    const put = async (name: object) => (await changeNames(request("PATCH", { names: [{ memberId: paolo, name: ATTACKER, ...name }], there: true }))).status
    for (const box of ["email", "is_admin", "constructor", undefined]) expect([box, await put({ box })]).toEqual([box, 400])
    await app.sql("update members set discipler_name = null where id = $1", [paolo])
    expect(await put({ box: "discipler", email: ATTACKER, column: "email" })).toBe(200)
    expect(await rowOf(paolo)).toEqual(before)
    expect(await app.sql("select discipler_name from members where id = $1", [paolo])).toEqual([{ discipler_name: ATTACKER }])
  })
})

describe("the public forms", () => {
  it("the card at the door, sent again with an email, still checks them in and leaves their address alone", async () => {
    const { id, clientId, before } = await guestLeader("Dalisay", card("Dalisay"))
    const again = await reply(await card("Dalisay")(clientId, ATTACKER))
    expect(again).toMatchObject({ status: 200, body: { passes: [{ firstName: "Dalisay" }] } })
    expect(await rowOf(id)).toEqual(before)
    expect(await app.sql("select 1 from members where email = $1", [ATTACKER])).toEqual([])
  })

  it("the retreat's form, sent again with an email, does the same", async () => {
    const [{ id: retreat }] = await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode) values ('Camp', $1, 'retreat') returning id",
      [addDays(manilaDay(), 30)],
    )
    const form = (clientId: string, email: string) =>
      signUpForRetreat(
        request("POST", {
          eventId: retreat,
          clientId,
          email,
          member: { first_name: "Hiraya", last_name: "Ligaya", contact_number: "0917 555 0102" },
          retreat: { birthdate: "2006-05-01", category: "youth" },
          privacyConsent: true,
        }),
      )
    const { id, clientId, before } = await guestLeader("Hiraya", form)
    expect((await form(clientId, ATTACKER)).status).toBe(200)
    expect(await rowOf(id)).toEqual(before)
  })

  it("can still add one for someone who isn't a leader", async () => {
    const clientId = randomUUID()
    await card("Mayumi")(clientId, "")
    expect((await card("Mayumi")(clientId, "mayumi@example.com")).status).toBe(200)
    expect(await app.sql("select email, is_guest from members where first_name = 'Mayumi'")).toEqual([{ email: "mayumi@example.com", is_guest: false }])
  })

  it("don't let a stranger who types a leader's email near their record", async () => {
    const paolo = await idOf(PAOLO)
    const answer = await reply(await card("Mallory")(randomUUID(), PAOLO))
    expect(answer.status).toBe(409)
    expect(await rowOf(paolo)).toMatchObject({ email: PAOLO })
  })

  it("My page doesn't take one, not even with the leader's own PIN", async () => {
    const paolo = await idOf(PAOLO)
    const { status, body } = await reply(await saveProfile(request("PUT", { memberId: paolo, pin: "1357", member: { nickname: "Pao", email: ATTACKER } })))
    expect([status, body.member.email]).toEqual([200, PAOLO])
    expect((await rowOf(paolo)).email).toBe(PAOLO)
  })
})

describe("an admin", () => {
  it("can change a leader's email by every route, and each one is in the log", async () => {
    const { id: guest } = await guestLeader("Tala", card("Tala"))
    await asAdmin()
    const paolo = await idOf(PAOLO)

    expect((await patch(paolo, { action: "updateDetails", fields: { email: "Paolo.New@Example.com" } })).status).toBe(200)
    expect([(await rowOf(paolo)).email, await lastLogged()]).toEqual(["paolo.new@example.com", { action: "change_email", subject_id: paolo }])

    expect((await patch(guest, { action: "makeMember", email: "tala@example.com" })).status).toBe(200)
    expect([await rowOf(guest), await lastLogged()]).toMatchObject([{ email: "tala@example.com", is_guest: false }, { action: "change_email", subject_id: guest }])

    // A core leader becomes an admin, with another email on the way.
    const answer = await reply(await invite(request("POST", { email: "paolo.admin@example.com", role: "admin", memberId: paolo, confirm: true, changeEmail: true })))
    expect(answer).toMatchObject({ status: 200, body: { email: "paolo.admin@example.com" } })
    const { entries } = (await reply(await readLog())).body
    expect(entries.slice(0, 2).map(({ action, person }: { action: string; person: string }) => [action, person])).toEqual([
      ["invite_leader", "Paolo Marasigan"],
      ["change_email", "Paolo Marasigan"],
    ])
    await app.sql("update members set is_admin = false where id = $1", [paolo])
  })

  it("puts everyone out who came in with the old email, on every phone, but not themselves", async () => {
    await login(request("POST", { email: PAOLO, pin: "1357" }))
    const paolosPhone = cookieValue(SESSION_COOKIE)!
    await asAdmin()
    await patch(await idOf(PAOLO), { action: "updateDetails", fields: { email: "paolo.new@example.com" } })
    const andrea = await idOf("admin@example.com")
    const elsewhere = cookieValue(SESSION_COOKIE)!
    expect((await patch(andrea, { action: "updateDetails", fields: { email: "andrea.new@example.com" } })).status).toBe(200)
    expect((await people()).status).toBe(200)
    expect((await readLog()).status).toBe(200)

    for (const old of [paolosPhone, elsewhere]) {
      jar.set(SESSION_COOKIE, old)
      expect((await people()).status).toBe(403)
    }
    await app.sql("update members set email = 'admin@example.com' where id = $1", [andrea])
  })

  it("can't make a leader of a guest, who has no email to send a code to", async () => {
    const clientId = randomUUID()
    await card("Ulan")(clientId, "")
    const [{ id }] = await app.sql<{ id: string }>("select id from members where first_name = 'Ulan'")
    await asAdmin()
    for (const action of ["toggleCore", "toggleAdmin"]) expect((await patch(id, { action, value: true })).status).toBe(409)
    expect(await app.sql("select 1 from members where id = $1 and (is_admin or is_youth_ya_core)", [id])).toEqual([])
  })
})

/**
 * Found by looking, so a new one can't be forgotten. If this fails, you've added
 * a place that writes to `members`. Make sure it can't touch a leader's email,
 * test that above, and only then put it on this list.
 */
it("there's no other place that writes to members", () => {
  const files = ["app", "lib"].flatMap((folder) =>
    readdirSync(join(process.cwd(), folder), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.tsx?$/.test(file))
      .map((file) => join(folder, file)),
  )
  const writes = files.filter((file) => {
    const code = readFileSync(join(process.cwd(), file), "utf8")
    return /from\("members"\)\s*(\/\/.*\s*)*\.(insert|update|upsert)\(/.test(code) || code.includes('rpc("register_and_checkin"')
  })
  expect(writes.sort()).toEqual([
    "app/api/admin/checkin/new/route.ts",
    "app/api/admin/disciples/names/route.ts", // the names people typed, and nothing else
    "app/api/admin/events/[id]/seminar/route.ts", // the seminars, and nothing else
    "app/api/admin/invite/route.ts",
    "app/api/admin/members/[id]/route.ts",
    "app/api/admin/members/route.ts",
    "app/api/admin/new-pin/route.ts", // their own PIN
    "app/api/admin/repairs/route.ts", // birthdays and photos from the old app
    "app/api/attend/pin-setup/route.ts", // their own PIN, and never a leader's
    "app/api/attend/profile/route.ts",
    "app/api/attend/register/route.ts",
    "app/api/attend/retreat-register/route.ts",
    "lib/file-card.ts",
    "lib/new-person.ts", // who invited them, and somebody new who was at a meeting: a guest, whose address is made from their id
    "lib/pin-server.ts", // their own PIN
  ])
})
