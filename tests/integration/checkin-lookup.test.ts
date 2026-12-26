import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as lookup } from "@/app/api/attend/lookup/route"

/**
 * "Do you know me?" has to find people by whatever they gave us, and tell
 * whoever is asking as little as possible.
 */

const app = startApp()
const today = manilaDay()

const add = async (member: Record<string, unknown>) => {
  const row = { email: `${crypto.randomUUID()}@example.com`, last_name: "Lookup", ...member }
  const names = Object.keys(row)
  const [{ id }] = await app.sql<{ id: string }>(
    `insert into members (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(row),
  )
  return id
}
const addEvent = async (name: string, day: string, more: { mode?: string; hidden?: boolean } = {}) =>
  (
    await app.sql<{ id: string }>("insert into events (name, event_date, registration_mode, is_active) values ($1, $2, $3, $4) returning id", [
      name,
      day,
      more.mode ?? "checkin",
      !more.hidden,
    ])
  )[0].id
const came = (memberId: string, eventId: string, at: string) =>
  app.sql("insert into attendance (member_id, event_id, status, checked_in_at, attended_at) values ($1, $2, 'attended', $3, $3)", [memberId, eventId, at])

const ask = async (query: string, eventId?: string) => (await reply(await lookup(request("POST", { query, eventId })))).body
const namesFor = async (query: string) => (await ask(query)).people.map((person: { firstName: string }) => person.firstName)

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("a number", () => {
  // The ways people write one, two in the same box included.
  const SPELLINGS = [
    "0917 123 4567",
    "0917-123-4567",
    "09171234567",
    "+639171234567",
    "+63 0917 123 4567",
    "0917 1234 567",
    "09171 234 567",
    "0917 12 34 567",
    "0917 123 45 67",
    "0917.123.4567",
    "0917.123.45.67",
    "0917-12-34-567",
    "0917123 4567 (nanay)",
    "(0917) 1234567",
    "(0917) 123-4567 / 0928 765 4321",
    "0928 765 4321 / 0917 1234 567",
  ]

  it("finds people with a number from abroad, or a parent's house phone", async () => {
    await add({ first_name: "Kristine", contact_number: "+1 (415) 555-2671" })
    await add({ first_name: "Lito", emergency_contact_number: "(02) 8942-1234" })
    expect(await namesFor("+1 415 555 2671")).toEqual(["Kristine"])
    expect(await namesFor("8942 1234")).toEqual(["Lito"])
    expect(await namesFor("8942 1235")).toEqual([])
    expect((await reply(await lookup(request("POST", { query: "12345" })))).status).toBe(400)
  })

  it("finds its owner, however it was saved and however it's typed", async () => {
    const id = await add({ first_name: "Dindo" })
    for (const saved of SPELLINGS) {
      await app.sql("update members set contact_number = $1 where id = $2", [saved, id])
      for (const typed of ["0917 123 4567", "09171234567", "+63 917 123 4567", "0917 1234 567"]) expect(await namesFor(typed), `${saved} by ${typed}`).toEqual(["Dindo"])
    }
  })

  it("finds the children of the parent whose number it is, just as well", async () => {
    const id = await add({ first_name: "Totoy", emergency_contact_name: "Liza" })
    for (const saved of SPELLINGS.map((spelling) => spelling.replace("0917", "0918").replace("917", "918"))) {
      await app.sql("update members set emergency_contact_number = $1 where id = $2", [saved, id])
      expect(await namesFor("0918 123 4567"), saved).toEqual(["Totoy"])
    }
  })

  it("isn't mistaken for one that only has the same digits in it", async () => {
    await add({ first_name: "Wrong", contact_number: "0919 111 2233 / 0919 444 5566" })
    // Ten digits in the right order, but spread over both numbers.
    expect(await namesFor("0919 112 4455")).toEqual([])
    // A digit too many isn't a number, let alone somebody else's.
    await add({ first_name: "Typo", contact_number: "0919 777 88991" })
    expect(await namesFor("0919 777 8899")).toEqual([])
  })

  it("that a family shares lists all of them once, whoever owns the phone first, and never a crowd", async () => {
    const number = "0920 555 0101"
    await add({ first_name: "Mama", contact_number: number, emergency_contact_number: number })
    for (const child of ["Una", "Dalawa"]) await add({ first_name: child, emergency_contact_number: number })
    const family = await namesFor(number)
    expect(family).toHaveLength(3)
    expect(family[0]).toBe("Mama")
    expect(family).toEqual(expect.arrayContaining(["Una", "Dalawa"]))

    for (let i = 0; i < 5; i++) await add({ first_name: `Extra${i}`, emergency_contact_number: number })
    expect(await namesFor(number)).toHaveLength(6)
  })
})

describe("what someone who only knows an email is told", () => {
  const email = "ligaya.asked@example.com"
  let ligaya: string
  const NOTHING = { state: "none", attendedAt: null, arrival: null, core: false }

  it("is nothing about a night that's over, or one that's hidden", async () => {
    ligaya = await add({ first_name: "Ligaya", email, is_youth_ya_core: true })
    const past = await addEvent("Last month", addDays(today, -30))
    const hidden = await addEvent("Cancelled", today, { hidden: true })
    const retreat = await addEvent("Last retreat", addDays(today, -60), { mode: "retreat" })
    for (const event of [past, hidden, retreat]) {
      await came(ligaya, event, `${addDays(today, -30)}T07:24:00Z`)
      const { people, registration } = await ask(email, event)
      expect(people).toEqual([{ id: ligaya, firstName: "Ligaya", lastInitial: "L.", ...NOTHING }])
      expect(registration).toBeNull()
    }
    // Nor, with no event asked about, that she's a leader.
    expect((await ask(email)).people[0].core).toBe(false)
  })

  it("is when they came in, only while that's their pass", async () => {
    const at = new Date(Date.now() - 60_000).toISOString()
    await came(ligaya, app.todayEventId, at)
    const [tonight] = (await ask(email, app.todayEventId)).people
    expect(tonight).toMatchObject({ state: "attended", core: false })
    expect(new Date(tonight.attendedAt).toISOString()).toBe(at)
    expect(tonight.arrival).toBeGreaterThan(0)

    // Moved to next month after people had come: here or not, but no times.
    const moved = await addEvent("Moved", addDays(today, 30))
    await came(ligaya, moved, at)
    expect((await ask(email, moved)).people[0]).toMatchObject({ state: "attended", attendedAt: null, arrival: null })
  })

  it("is, for a retreat that's coming, whether there's a photo and a guardian, and not whose", async () => {
    const retreat = await addEvent("Next retreat", addDays(today, 20), { mode: "retreat" })
    await app.sql(
      `insert into attendance (member_id, event_id, status, category, is_core, guardian_name, guardian_contact, baby_photo_url)
       values ($1, $2, 'registered', 'youth', true, 'Nora', '0917 000 1111', 'baby.jpg')`,
      [ligaya, retreat],
    )
    const answer = await ask(email, retreat)
    expect(answer.people[0]).toMatchObject({ state: "registered", attendedAt: null, core: false })
    expect(answer.registration).toEqual({ category: "youth", is_core: true, has_baby_photo: true, has_guardian: true })
    expect(JSON.stringify(answer)).not.toMatch(/Nora|1111|baby\.jpg/)

    // Nor that she's a leader, unless whoever asks is one.
    expect((await login(request("POST", { email: "core@example.com", pin: "1357" }))).status).toBe(200)
    expect((await ask(email, retreat)).people[0].core).toBe(true)
    clearCookies()
  })
})

describe("a retreat that has ended", () => {
  it("can still be asked about by a leader who is adding someone, and by nobody who used to be one", async () => {
    const retreat = await addEvent("Just ended", addDays(today, -3), { mode: "retreat" })
    const rica = await add({ first_name: "Rica", email: "rica.retreat@example.com" })
    await came(rica, retreat, `${addDays(today, -3)}T01:00:00Z`)
    const leader = await add({ first_name: "Former", email: "former.leader@example.com", is_youth_ya_core: true, pin: "8642" })
    expect((await login(request("POST", { email: "former.leader@example.com", pin: "8642" }))).status).toBe(200)

    const told = await ask("rica.retreat@example.com", retreat)
    expect(told.people[0]).toMatchObject({ state: "attended", attendedAt: expect.any(String) })
    expect(told.registration).toMatchObject({ has_guardian: false })
    // An ordinary night that's over has no such form.
    const fellowship = await addEvent("Over too", addDays(today, -3))
    await came(rica, fellowship, `${addDays(today, -3)}T07:00:00Z`)
    expect((await ask("rica.retreat@example.com", fellowship)).people[0].state).toBe("none")

    // The cookie on their phone is good for months. Their access isn't.
    await app.sql("update members set is_youth_ya_core = false where id = $1", [leader])
    expect((await ask("rica.retreat@example.com", retreat)).people[0].state).toBe("none")
  })
})

describe("when the database doesn't answer about the event", () => {
  it("says so, instead of treating someone who has signed up as if they hadn't", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const real = globalThis.fetch
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).includes("/rest/v1/events") ? Promise.reject(new TypeError("connection reset")) : real(input, init),
    )
    try {
      const { status, body } = await reply(await lookup(request("POST", { query: "hannah.pascual@example.com", eventId: app.todayEventId })))
      expect(status).toBe(500)
      expect(body.error).toMatch(/Please try again/)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
