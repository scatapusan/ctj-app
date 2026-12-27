import { randomUUID } from "node:crypto"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as screenOpens } from "@/app/api/admin/screen/route"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"
import { POST as register } from "@/app/api/attend/register/route"
import { PATCH as change, POST as signUp } from "@/app/api/attend/retreat-register/route"

/**
 * Who ends up on a retreat's list, and with whose answers. Brothers and sisters
 * share a phone, a number and an email, replies get lost, and the youngest have
 * nothing to look up at all.
 */

const app = startApp()
const today = manilaDay()
let camp = ""

const addRetreat = async (name: string, day: string, startTime: string | null = null) =>
  (
    await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode, start_time) values ($1, $2, 'retreat', $3) returning id",
      [name, day, startTime],
    )
  )[0].id

interface Person {
  id: string
  email: string
  first_name: string
  last_name: string
  contact_number: string | null
  birthdate: string | null
  emergency_contact_number: string | null
  is_guest: boolean
}
const called = (last: string) =>
  app.sql<Person>("select *, birthdate::text from members where last_name = $1 order by created_at, first_name", [last])
const onList = async (memberId: string, event = camp) =>
  (await app.sql("select *, birthdate::text from attendance where member_id = $1 and event_id = $2", [memberId, event]))[0]
const idOf = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
const add = async (row: Record<string, unknown>): Promise<string> => {
  const names = Object.keys(row)
  const [{ id }] = await app.sql<{ id: string }>(
    `insert into members (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(row),
  )
  return id
}

const MOTHER = { guardian_name: "Lorna", guardian_contact: "0918 700 1111" }
/** The form as someone new fills it in. Sixteen, unless they say otherwise. */
const form = (member: Record<string, unknown>, over: Record<string, unknown> = {}, answers: Record<string, unknown> = {}) => ({
  eventId: camp,
  clientId: randomUUID(),
  member,
  retreat: { birthdate: "2010-05-05", category: "youth", is_core: false, ...MOTHER, ...answers },
  privacyConsent: true,
  guardianConsent: true,
  ...over,
})
const send = async (body: unknown, ip?: string) => reply(await signUp(request("POST", body, { ip })))
const fix = async (body: unknown, ip?: string) => reply(await change(request("PATCH", body, { ip })))
const asLeader = () => login(request("POST", { email: "core@example.com", pin: "1357" }))

beforeAll(async () => {
  camp = await addRetreat("Summer Camp", addDays(today, 20), "08:00")
})
beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("brothers and sisters on one phone, one number and one email", () => {
  const shared = { contact_number: "0917 111 0000", last_name: "Bonifacio" }

  it("all get on the list, one after the other", async () => {
    const andres = await send(form({ ...shared, first_name: "Andres" }, { email: "bonifacio.family@example.com" }))
    expect(andres).toMatchObject({ status: 200, body: { firstName: "Andres", known: false } })

    // The same email again. It says what to do, and doesn't give away whose it is.
    const procopio = form({ ...shared, first_name: "Procopio" }, { email: "bonifacio.family@example.com" }, { birthdate: "2012-01-09" })
    const taken = await send(procopio)
    expect(taken).toMatchObject({ status: 409, body: { field: "email" } })
    expect(taken.body.error).toMatch(/leave this empty/)
    expect(JSON.stringify(taken.body)).not.toContain("Andres")
    expect(await send({ ...procopio, email: "" })).toMatchObject({ status: 200, body: { firstName: "Procopio", known: false } })

    const espiridiona = form({ ...shared, first_name: "Espiridiona" }, {}, { birthdate: "2008-03-02" })
    expect(await send(espiridiona)).toMatchObject({ status: 200, body: { firstName: "Espiridiona", known: false } })

    const family = await called("Bonifacio")
    expect(family.map((one) => [one.first_name, one.is_guest])).toEqual([["Andres", false], ["Procopio", true], ["Espiridiona", true]])
    for (const one of family) expect(await onList(one.id)).toMatchObject({ status: "registered", guardian_contact: "0918 700 1111" })
  })

  it("aren't taken for each other when their names are nearly the same", async () => {
    const number = { contact_number: "0917 111 0001", last_name: "Magbanua" }
    const names = [["Kyla", "2011-08-20"], ["Kyle", "2010-01-05"], ["John Mark", "2009-02-02"], ["John Paul", "2012-03-03"]]
    for (const [first_name, birthdate] of names) {
      expect((await send(form({ ...number, first_name }, {}, { birthdate }))).body, first_name).toMatchObject({ firstName: first_name, known: false })
    }
    expect((await called("Magbanua")).map((one) => one.first_name)).toEqual(names.map(([first]) => first))
  })
})

describe("a thirteen-year-old with no phone and no email", () => {
  const migoy = () => form({ first_name: "Migoy", last_name: "Ramos" }, {}, { birthdate: "2013-04-04", guardian_contact: "0918 555 7777" })

  it("can sign up, and can be found by their mother's number from then on", async () => {
    expect((await send(migoy())).status).toBe(200)
    const [person] = await called("Ramos")
    expect(person).toMatchObject({ is_guest: true, contact_number: null, emergency_contact_number: "0918 555 7777", birthdate: "2013-04-04" })
    expect(await onList(person.id)).toMatchObject({ guardian_name: "Lorna", guardian_contact: "0918 555 7777", birthdate: "2013-04-04" })
    // Which also lets them choose a PIN by themselves.
    const { body } = await reply(await setupPin(request("POST", { memberId: person.id })))
    expect(body).toMatchObject({ asks: ["birthdate", "guardianMobile"] })
  })

  it("isn't added twice when they sign up again on another phone", async () => {
    expect(await send(migoy())).toMatchObject({ status: 200, body: { known: true } })
    expect(await called("Ramos")).toHaveLength(1)
  })

  it("has the right number on their record once it's corrected, so it finds them next time", async () => {
    const [person] = await called("Ramos")
    const retreat = { birthdate: "2013-04-04", category: "youth", guardian_name: "Lorna", guardian_contact: "0918 555 8888" }
    expect((await fix({ eventId: camp, memberId: person.id, retreat })).status).toBe(200)
    expect(await onList(person.id)).toMatchObject({ guardian_contact: "0918 555 8888" })
    // Leaders look there first, and so does Find me: the old one mustn't be what they find.
    expect((await called("Ramos"))[0].emergency_contact_number).toBe("0918 555 8888")
  })
})

describe("someone on file already who fills in the form for new people", () => {
  it("is signed up as themselves, without a second record", async () => {
    const hannah = await idOf("hannah.pascual@example.com")
    const [{ contact_number, birthdate }] = await app.sql("select contact_number, birthdate::text from members where id = $1", [hannah])
    const { status, body } = await send(
      form({ first_name: "Hannah", last_name: "Pascual", contact_number }, { email: "hannah.new@example.com" }, { birthdate }),
    )
    expect(status).toBe(200)
    expect(body).toMatchObject({ memberId: hannah, firstName: "Hannah", known: true })
    expect(await called("Pascual")).toHaveLength(1)
    expect(await onList(hannah)).toMatchObject({ status: "registered", guardian_name: "Lorna" })
    // A number is enough to be found with, not to change someone's email.
    const [record] = await app.sql("select email, emergency_contact_number, privacy_consent_at from members where id = $1", [hannah])
    expect(record).toMatchObject({ email: "hannah.pascual@example.com", emergency_contact_number: null, privacy_consent_at: expect.any(Date) })
  })

  it("can change their answers that way, if they know the birthday", async () => {
    const id = await add({ email: "paula@example.com", first_name: "Paula", last_name: "Twice", contact_number: "0917 222 0001", birthdate: "2010-05-05" })
    const again = (birthdate: string, guardian_contact: string) =>
      send(form({ first_name: "Paula", last_name: "Twice", contact_number: "0917 222 0001" }, {}, { birthdate, guardian_contact }))
    expect((await again("2010-05-05", "0918 700 1111")).status).toBe(200)
    expect(await again("2010-05-06", "0999 000 0000")).toMatchObject({ status: 403, body: { field: "birthdate" } })
    expect((await onList(id)).guardian_contact).toBe("0918 700 1111")
    expect((await again("2010-05-05", "0918 700 2222")).status).toBe(200)
    expect((await onList(id)).guardian_contact).toBe("0918 700 2222")
  })
})

describe("a form whose reply got lost", () => {
  it("is one person when it's sent again, with everything they corrected", async () => {
    const first = form({ first_name: "Denver", last_name: "Lostreply", contact_number: "0917 300 0001" })
    await send(first)
    const second = {
      ...first,
      member: { ...first.member, contact_number: "0917 300 0011", address: "Parang" },
      retreat: { ...first.retreat, birthdate: "2010-05-15", guardian_contact: "0918 700 2222" },
    }
    expect(await send(second)).toMatchObject({ status: 200, body: { firstName: "Denver", known: false } })
    const people = await called("Lostreply")
    expect(people).toHaveLength(1)
    expect(people[0]).toMatchObject({ contact_number: "0917 300 0011", address: "Parang", birthdate: "2010-05-15" })
    expect(await onList(people[0].id)).toMatchObject({ guardian_contact: "0918 700 2222", birthdate: "2010-05-15" })
  })

  it("keeps a corrected guardian's number when they gave an email too", async () => {
    const first = form({ first_name: "Denise", last_name: "Withemail", contact_number: "0917 300 0002" }, { email: "denise.with@example.com" })
    await send(first)
    expect((await send({ ...first, retreat: { ...first.retreat, guardian_contact: "0918 700 2222" } })).status).toBe(200)
    const people = await called("Withemail")
    expect(people).toHaveLength(1)
    expect((await onList(people[0].id)).guardian_contact).toBe("0918 700 2222")
  })

  it("never writes one twin over the other, with one email, one number and one birthday between them", async () => {
    const mara = form({ first_name: "Mara", last_name: "Twins", contact_number: "0917 300 0006", birthdate: "2011-02-02" }, { email: "twins@example.com" })
    await send(mara)
    const maya = form({ first_name: "Maya", last_name: "Twins", contact_number: "0917 300 0006", birthdate: "2011-02-02" }, { email: "twins@example.com" })
    expect(await send(maya)).toMatchObject({ status: 409, body: { field: "email" } })
    // Told to leave the email empty, she does.
    expect(await send({ ...maya, email: "" })).toMatchObject({ status: 200, body: { firstName: "Maya", known: false } })
    expect((await called("Twins")).map((one) => one.first_name).sort()).toEqual(["Mara", "Maya"])
  })

  it("doesn't erase what the card at the door asked for and this form doesn't", async () => {
    const jaya = { first_name: "Jaya", last_name: "Sameday", birthdate: "2010-05-05", contact_number: "0917 432 1000" }
    const email = "jaya.sameday@example.com"
    const atTheDoor = { nickname: "Jai", emergency_contact_name: "Rosario", emergency_contact_number: "0918 432 1000" }
    const consent = { privacyConsent: true, guardianConsent: true }
    await register(request("POST", { eventId: app.todayEventId, clientId: randomUUID(), email, member: { ...jaya, ...atTheDoor }, ...consent }))
    const { birthdate, ...member } = jaya
    const signedUp = await reply(
      await signUp(request("POST", { eventId: camp, clientId: randomUUID(), email, member, ...consent, retreat: { birthdate, category: "youth", ...MOTHER } })),
    )
    expect(signedUp.status).toBe(200)
    expect(await called("Sameday")).toMatchObject([atTheDoor])
  })

  it("with an email, keeps what else they corrected, on the retreat's form and on the card at the door", async () => {
    const kim = { first_name: "Kim", last_name: "Withemail", contact_number: "0917 300 0004" }
    const first = form(kim, { email: "kim.with@example.com" })
    await send(first)
    expect(await send({ ...first, member: { ...kim, address: "Parang" } })).toMatchObject({ status: 200, body: { firstName: "Kim", known: false } })
    expect(await called("Withemail")).toMatchObject([{ first_name: "Denise" }, { first_name: "Kim", address: "Parang" }])

    const card = (emergency_contact_number: string) => ({
      eventId: app.todayEventId,
      clientId: "5f0c3a4e-0f0e-4b53-8a53-3a1d1b9c7a11",
      email: "mikko@example.com",
      member: { first_name: "Mikko", last_name: "Atdoor", birthdate: "2011-03-02", contact_number: "0917 300 0005", emergency_contact_name: "Nanay", emergency_contact_number },
      privacyConsent: true,
      guardianConsent: true,
    })
    await register(request("POST", card("0918 800 1111")))
    expect((await reply(await register(request("POST", card("0918 800 2222"))))).body).toMatchObject({ known: false, passes: [{ firstTime: true }] })
    expect(await called("Atdoor")).toMatchObject([{ emergency_contact_number: "0918 800 2222" }])
  })

  it("isn't somebody else's just because they typed the same email a moment later", async () => {
    const lea = { first_name: "Lea", last_name: "Target", contact_number: null }
    await register(
      request("POST", {
        eventId: app.todayEventId,
        clientId: randomUUID(),
        email: "lea.target@example.com",
        member: { ...lea, birthdate: "2012-07-07", emergency_contact_name: "Nora", emergency_contact_number: "0917 333 4444" },
        privacyConsent: true,
        guardianConsent: true,
      }),
    )
    // A classmate knows her email and her birthday, and would like the last four digits to be theirs.
    const classmate = (more: object) =>
      register(
        request("POST", {
          eventId: app.todayEventId,
          clientId: randomUUID(),
          email: "lea.target@example.com",
          member: { ...lea, birthdate: "2012-07-07", emergency_contact_name: "Nora", ...more },
          privacyConsent: true,
          guardianConsent: true,
        }),
      )
    await classmate({ emergency_contact_number: "0999 000 0000" })
    await classmate({ emergency_contact_number: "0917 333 4444", contact_number: "0999 000 0000" })
    expect(await called("Target")).toMatchObject([{ contact_number: null, emergency_contact_number: "0917 333 4444" }])

    // Another one has the number and not the birthday, and would like it to be theirs.
    const jon = form({ first_name: "Jon", last_name: "Targeted", contact_number: "0917 300 0007" }, { email: "jon.targeted@example.com" })
    await send(jon)
    await send({ ...jon, clientId: randomUUID(), retreat: { ...jon.retreat, birthdate: "2001-01-01" } })
    expect(await called("Targeted")).toMatchObject([{ birthdate: "2010-05-05" }])

    // And a leader who was invited this morning has neither yet. Nothing on both sides isn't the same birthday.
    await add({ email: "new.leader@example.com", first_name: "Nina", last_name: "Invited" })
    await register(
      request("POST", { eventId: app.todayEventId, clientId: randomUUID(), email: "new.leader@example.com", member: { first_name: "Nina", last_name: "Renamed" }, privacyConsent: true, guardianConsent: true }),
    )
    expect(await called("Invited")).toHaveLength(1)
  })

  it("can't change a record that has a PIN by now, or one from yesterday", async () => {
    for (const [last_name, since] of [
      ["Haspin", "pin = '7351', updated_at = now() + interval '1 minute'"],
      ["Yesterday", "created_at = now() - interval '13 hours', updated_at = now() - interval '13 hours'"],
    ]) {
      const member = { first_name: "Noli", last_name, contact_number: "0917 300 0006" }
      const first = form(member, { email: `${last_name.toLowerCase()}@example.com` })
      await send(first)
      await app.sql(`update members set ${since} where last_name = $1`, [last_name])
      expect(await send({ ...first, member: { ...member, address: "Somewhere else" } })).toMatchObject({ status: 200, body: { known: true } })
      expect(await called(last_name)).toMatchObject([{ address: null }])
      await app.sql("delete from members where last_name = $1", [last_name])
    }
  })

  it("is the next person when there's another name on it, whichever try it is", async () => {
    const ana = form({ first_name: "Ana", last_name: "Handover", contact_number: "0917 300 0003" })
    await send(ana)
    const ben = { ...ana, member: { ...ana.member, first_name: "Ben" }, retreat: { ...ana.retreat, birthdate: "2012-03-03" } }
    expect((await send(ben)).body).toMatchObject({ firstName: "Ben", known: false })
    // Ben's reply gets lost as well, and he corrects something before trying again.
    const corrected = { ...ben, retreat: { ...ben.retreat, guardian_contact: "0918 700 3333" } }
    expect((await send(corrected)).body).toMatchObject({ firstName: "Ben", known: false })
    const [first, second, ...more] = await called("Handover")
    expect(more).toEqual([])
    expect([first.first_name, second.first_name]).toEqual(["Ana", "Ben"])
    expect((await onList(first.id)).guardian_contact).toBe("0918 700 1111")
    expect((await onList(second.id)).guardian_contact).toBe("0918 700 3333")
  })

  it("changes the sign-up of someone on file, whichever of two birthdays we have is wrong", async () => {
    // Their record has a typo in it, so only the sign-up knows the right one.
    const id = await add({ email: "rica@example.com", first_name: "Rica", last_name: "Typo", birthdate: "2009-01-01" })
    const body = (birthdate: string, guardian_contact: string) => ({
      eventId: camp, memberId: id, privacyConsent: true, guardianConsent: true,
      retreat: { birthdate, category: "youth", guardian_name: "Lorna", guardian_contact },
    })
    expect((await send(body("2010-01-01", "0918 700 1111"))).status).toBe(200)
    expect((await send(body("2010-01-01", "0918 700 2222"))).status).toBe(200)
    expect((await onList(id)).guardian_contact).toBe("0918 700 2222")
    expect((await send(body("2010-02-02", "0999 000 0000"))).status).toBe(403)
    expect((await onList(id)).guardian_contact).toBe("0918 700 2222")
  })
})

describe("guessing at birthdays", () => {
  it("is stopped after a hundred from one address, however many sign-ups they're spread over", async () => {
    const ip = "203.0.113.120"
    const ids: string[] = []
    for (let i = 0; i < 21; i++) {
      const id = await add({ email: `guess${i}@example.com`, first_name: `Guess${i}`, last_name: "Birthday", birthdate: "2010-05-05" })
      await app.sql("insert into attendance (member_id, event_id, status, category) values ($1, $2, 'registered', 'youth')", [id, camp])
      ids.push(id)
    }
    const guess = async (id: string, birthdate: string, from?: string) =>
      (await fix({ eventId: camp, memberId: id, retreat: { birthdate, category: "youth", ...MOTHER } }, from)).status
    const statuses: number[] = []
    for (let i = 0; i < 100; i++) {
      __resetRateLimit()
      statuses.push(await guess(ids[i % 20], "2010-06-06", ip))
    }
    expect(statuses).toEqual(Array(100).fill(403))
    expect(await guess(ids[20], "2010-05-05", ip)).toBe(429)
    expect(await guess(ids[20], "2010-05-05")).toBe(200)
  })
})

describe("a parent's number with a digit missing", () => {
  it("is caught while they're still there to fix it", async () => {
    const { status, body } = await send(form({ first_name: "Pia", last_name: "Digits" }, {}, { guardian_contact: "0918 444 555" }))
    expect(status).toBe(400)
    expect(body.error).toMatch(/parent or guardian's number: That has 10 digits/)
    expect(await called("Digits")).toHaveLength(0)
  })

  it("doesn't stop someone from changing something else, if it was saved that way before", async () => {
    const id = await add({ email: "old.number@example.com", first_name: "Olive", last_name: "Oldnumber", birthdate: "2010-05-05" })
    await app.sql(
      "insert into attendance (member_id, event_id, status, category, guardian_name, guardian_contact) values ($1, $2, 'registered', 'youth', 'Lorna', '0918 444 555')",
      [id, camp],
    )
    const retreat = { birthdate: "2010-05-05", category: "youth", is_core: true }
    expect((await fix({ eventId: camp, memberId: id, retreat })).status).toBe(200)
    expect(await onList(id)).toMatchObject({ is_core: true, guardian_contact: "0918 444 555" })
  })
})

describe("a walk-in, on a leader's phone", () => {
  const adult = { birthdate: "2000-01-01", category: "ya", guardian_name: "", guardian_contact: "" }

  it("doesn't need the childhood photo, and everyone else still does", async () => {
    const vince = await idOf("vince.alcantara@example.com")
    const body = { eventId: camp, memberId: vince, privacyConsent: true, retreat: adult }
    const refused = await send(body)
    expect(refused.status).toBe(400)
    expect(refused.body.error).toMatch(/childhood photo/)
    // Saying so isn't enough. It takes a leader's sign-in.
    expect((await send({ ...body, walkIn: true })).status).toBe(403)

    await asLeader()
    // The big screen came up in the next tab while they were filling it in. This form has no box for a PIN, so it says where there is one.
    await screenOpens()
    expect(await send({ ...body, walkIn: true })).toMatchObject({ status: 401, body: { error: expect.stringMatching(/Open the door list in another tab, type it there, and tap again/) } })
    expect((await confirmPin(request("POST", { pin: "1357" }))).status).toBe(200)
    expect((await send({ ...body, walkIn: true })).status).toBe(200)
    expect(await onList(vince)).toMatchObject({ status: "attended", category: "ya", baby_photo_url: null })
  })

  it("still needs someone to call for anyone under 18", async () => {
    await asLeader()
    const kid = form({ first_name: "Totoy", last_name: "Alone" }, { walkIn: true }, { guardian_name: "", guardian_contact: "" })
    expect((await send(kid)).status).toBe(400)
    expect((await send({ ...kid, retreat: { ...kid.retreat, ...MOTHER } })).status).toBe(200)
    expect(await onList((await called("Alone"))[0].id)).toMatchObject({ status: "attended", guardian_contact: "0918 700 1111" })
  })

  it("is marked as here even when they had signed up on another phone a moment ago", async () => {
    const id = await add({ email: "early@example.com", first_name: "Early", last_name: "Signup", birthdate: "2000-01-01" })
    await app.sql("insert into attendance (member_id, event_id, status, category) values ($1, $2, 'registered', 'youth')", [id, camp])
    await asLeader()
    expect((await send({ eventId: camp, memberId: id, walkIn: true, privacyConsent: true, retreat: adult })).status).toBe(200)
    expect(await onList(id)).toMatchObject({ status: "attended", category: "ya", attended_at: expect.any(Date) })
  })
})

describe("a leader checking in someone who signed up with the wrong birthday", () => {
  it("isn't told to ask a leader", async () => {
    const dodo = form({ first_name: "Dodo", last_name: "Mistyped" })
    expect((await send(dodo)).status).toBe(200)
    const corrected = { ...dodo, clientId: randomUUID(), walkIn: true, retreat: { ...dodo.retreat, birthdate: "2010-05-06" } }
    await login(request("POST", { email: "core@example.com", pin: "1357" }))
    expect((await send(corrected)).status).toBe(200)
    const [{ id }] = await called("Mistyped")
    expect(await onList(id)).toMatchObject({ status: "attended", birthdate: "2010-05-06" })
  })
})

describe("a walk-in added to a retreat that's over", () => {
  const day = addDays(today, -40)
  const thatMorning = new Date(`${day}T08:00:00+08:00`)
  let past = ""
  beforeAll(async () => {
    past = await addRetreat("Last Retreat", day, "08:00")
  })
  beforeEach(asLeader)
  const walkIn = { walkIn: true, privacyConsent: true, guardianConsent: true }

  it("came that day and not today, new or on file", async () => {
    const vince = await idOf("vince.alcantara@example.com")
    const known = await send({ eventId: past, memberId: vince, ...walkIn, retreat: { birthdate: "2000-01-01", category: "ya" } })
    expect(known.status).toBe(200)
    expect(new Date(known.body.attendedAt)).toEqual(thatMorning)
    expect(await onList(vince, past)).toMatchObject({ status: "attended", attended_at: thatMorning, checked_in_at: thatMorning })

    // Twice, because the second try mustn't move it to today either.
    const late = form({ first_name: "Late", last_name: "Comer", contact_number: "0917 400 0001" }, { eventId: past, walkIn: true })
    for (let i = 0; i < 2; i++) {
      expect((await send(late)).status).toBe(200)
      const [person] = await called("Comer")
      expect(await onList(person.id, past)).toMatchObject({ status: "attended", attended_at: thatMorning, checked_in_at: thatMorning })
    }
  })

  it("keeps the day they signed up, if they had", async () => {
    const id = await add({ email: "forgotten@example.com", first_name: "Forgotten", last_name: "Mark", birthdate: "2000-01-01" })
    const signedUp = new Date(`${addDays(day, -10)}T12:00:00+08:00`)
    await app.sql("insert into attendance (member_id, event_id, status, checked_in_at) values ($1, $2, 'registered', $3)", [id, past, signedUp])
    const { status } = await send({ eventId: past, memberId: id, ...walkIn, retreat: { birthdate: "2000-01-01", category: "ya" } })
    expect(status).toBe(200)
    expect(await onList(id, past)).toMatchObject({ status: "attended", attended_at: thatMorning, checked_in_at: signedUp })
  })
})

describe("what a stranger can put on file", () => {
  it("is never access, nor a picture from somewhere else", async () => {
    const sneaky = form(
      { first_name: "Sneaky", last_name: "Stranger", is_admin: true, is_youth_ya_core: true, pin: "7351", photo_url: "http://tracker.example.com/a.gif" },
      {},
      { birthdate: "2000-01-01", category: "ya", is_core: true, baby_photo_url: "http://169.254.169.254/latest/meta-data/" },
    )
    expect((await send(sneaky)).status).toBe(200)
    const [person] = await app.sql("select id, is_admin, is_youth_ya_core, pin, photo_url from members where last_name = 'Stranger'")
    expect(person).toMatchObject({ is_admin: false, is_youth_ya_core: false, pin: "1234", photo_url: null })
    expect(await onList(person.id)).toMatchObject({ status: "registered", attended_at: null, is_core: true, baby_photo_url: null })
  })
})
