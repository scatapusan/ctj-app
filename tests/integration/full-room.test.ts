import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as going } from "@/app/api/attend/going/route"
import { POST as lookup } from "@/app/api/attend/lookup/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"
import { POST as register } from "@/app/api/attend/register/route"
import { PATCH as changeSignUp, POST as signUp } from "@/app/api/attend/retreat-register/route"
import { POST as upload } from "@/app/api/photos/upload/route"

/**
 * Everyone at an event shares the church Wi-Fi, and to the app that's one
 * address. Nobody may be turned away because of the others (lib/full-room.ts).
 */
const app = startApp()
const WIFI = "203.0.113.40"
const look = async (query: string, ip = WIFI) => reply(await lookup(request("POST", { query }, { ip })))
const card = (over: object = {}) => ({
  eventId: app.todayEventId,
  clientId: randomUUID(),
  member: { first_name: "Bago", last_name: "Kaibigan", birthdate: "2000-01-01" },
  privacyConsent: true,
  ...over,
})
const refusedFor = (wait: string) => ({ status: 429, body: { error: `Too many people at once. Please wait ${wait}, or ask a leader to help.` } })
/** So many of these from there by now, and what's left of the time they count for. */
const already = (scope: string, hits: number, left: string) =>
  app.sql("update auth_throttle set hits = $2, window_ends_at = now() + $3::interval where key like $1", [`${scope}:%`, hits, left])
/** Another server, with only the database to go by. */
const nextServer = () => __resetRateLimit()

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await app.sql("delete from auth_throttle")
})

it("gets forty people in within the same minute, ten of them new", async () => {
  const onList = await app.sql<{ id: string; email: string }>("select id, email from members where not is_guest limit 30")
  const statuses: number[] = []
  for (let i = 0; i < 10; i++) {
    // As the page tells them to: their email, then their number, then a parent's.
    for (const query of [`bago${i}@example.com`, `0917 000 ${1000 + i}`, `0918 000 ${1000 + i}`]) statuses.push((await look(query)).status)
    const member = { first_name: `Bago${i}`, last_name: "Kaibigan", birthdate: "2000-01-01" }
    statuses.push((await register(request("POST", card({ member }), { ip: WIFI }))).status)
  }
  for (const { id, email } of onList) {
    statuses.push((await look(email)).status)
    // Nothing seemed to happen, so they tapped again.
    for (let taps = 0; taps < 2; taps++) statuses.push((await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [id] }, { ip: WIFI }))).status)
  }
  expect(statuses).toEqual(Array(10 * 4 + 30 * 3).fill(200))
})

describe("a script on that address", () => {
  it("finds out no more than a hundred emails a minute and five hundred a day, and everyone there is told what to do", async () => {
    for (let i = 0; i < 100; i++) expect((await look(`guess${i}@example.com`)).status, `guess ${i + 1}`).toBe(200)
    await already("lookup-miss", 100, "41 seconds")
    nextServer()
    expect(await look("guess100@example.com")).toEqual(refusedFor("41 seconds"))
    // Real ones too, or the refusal itself would say which are real. Not from anywhere else.
    expect(await look("hannah.pascual@example.com")).toEqual(refusedFor("41 seconds"))
    expect((await look("hannah.pascual@example.com", "203.0.113.41")).status).toBe(200)

    await already("lookup-miss", 0, "1 minute")
    await already("lookup-miss-day", 499, "9 hours")
    nextServer()
    expect((await look("guess101@example.com")).status).toBe(200)
    expect(await look("guess102@example.com")).toEqual(refusedFor("9 hours"))
  })

  it("puts no more than five hundred people on our list in a day, at the door and for a retreat together", async () => {
    const [{ id: camp }] = await app.sql<{ id: string }>(
      "insert into events (name, event_date, registration_mode) values ('Camp', $1, 'retreat') returning id",
      [addDays(manilaDay(), 30)],
    )
    const atTheDoor = async () => reply(await register(request("POST", card(), { ip: WIFI })))
    const forCamp = async () =>
      reply(await signUp(request("POST", card({ eventId: camp, retreat: { birthdate: "2000-01-01", category: "ya", is_core: true } }), { ip: WIFI })))
    expect((await atTheDoor()).status).toBe(200)
    await already("register", 299, "7 minutes")
    nextServer()
    expect((await forCamp()).status).toBe(200)
    expect(await atTheDoor()).toEqual(refusedFor("7 minutes"))
    expect(await forCamp()).toEqual(refusedFor("7 minutes"))
    await already("register", 0, "10 minutes")
    await already("register-day", 500, "3 hours")
    nextServer()
    expect(await forCamp()).toEqual(refusedFor("3 hours"))
  })

  it("leaves no more than three hundred photos a day with us", async () => {
    const send = async (ip = WIFI) => {
      const body = new FormData()
      body.append("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "me.jpg", { type: "image/jpeg" }))
      return reply(await upload(new Request("http://localhost/", { method: "POST", headers: { "x-forwarded-for": ip }, body })))
    }
    expect((await send()).status).toBe(200)
    await already("photo-day", 300, "6 hours")
    nextServer()
    expect(await send()).toEqual(refusedFor("6 hours"))
    expect((await send("203.0.113.43")).status).toBe(200)
  })

  it("tries no more than three hundred PINs a day, whoever they're for", async () => {
    const [{ id }] = await app.sql<{ id: string }>("update members set pin = '7351' where email = 'marco.salonga@example.com' returning id")
    const open = async (pin: string, ip = WIFI) => reply(await openProfile(request("POST", { memberId: id, pin }, { ip })))
    expect((await open("0101")).status).toBe(401)
    await already("pin-ip-day", 300, "5 hours")
    nextServer()
    expect(await open("7351")).toEqual(refusedFor("5 hours"))
    expect((await open("7351", "203.0.113.42")).status).toBe(200)
  })

  it.each([
    ["checking in", checkIn],
    ["saying who's coming", going],
    ["looking people up", lookup],
    ["signing up for a retreat", signUp],
    ["changing a sign-up", changeSignUp],
  ])("asks no more than three hundred times a minute, for %s", async (_, route) => {
    const status = async () => (await route(request(route === changeSignUp ? "PATCH" : "POST", {}, { ip: WIFI }))).status
    const statuses = await Promise.all(Array.from({ length: 300 }, status))
    expect(new Set(statuses)).toEqual(new Set([400]))
    expect(await status()).toBe(429)
  })
})
