import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { rememberedIds } from "@/lib/people-cookie"
import { getPublicEvents } from "@/lib/public-events"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as going } from "@/app/api/attend/going/route"
import { DELETE as forget, POST as remember } from "@/app/api/attend/remember/route"
import { GET as calendar } from "@/app/calendar/route"

/** What the public can do with an event's id or a member's, and what they can't. */

const app = startApp()
const today = manilaDay()
const added: string[] = []

async function addEvent(name: string, day: string, { mode = "checkin", hidden = false } = {}) {
  const [{ id }] = await app.sql<{ id: string }>(
    "insert into events (name, event_date, registration_mode, is_active) values ($1, $2, $3, $4) returning id",
    [name, day, mode, !hidden],
  )
  added.push(id)
  return id
}
const people = async (howMany: number) =>
  (await app.sql<{ id: string }>("select id from members where birthdate is not null order by id limit $1", [howMany])).map((row) => row.id)
const rowsFor = (eventId: string) => app.sql("select status from attendance where event_id = $1", [eventId])

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})
afterEach(async () => {
  await app.sql("delete from events where id = any($1)", [added.splice(0)])
})

describe("an event that's hidden", () => {
  it("can't be checked in to, or said yes to, by someone who still has its link", async () => {
    const [memberId] = await people(1)
    const tonight = await addEvent("Cancelled", today, { hidden: true })
    const { status, body } = await reply(await checkIn(request("POST", { eventId: tonight, memberIds: [memberId] })))
    expect(status).toBe(409)
    expect(body.error).toMatch(/couldn't find that event/)
    expect(JSON.stringify(body)).not.toContain("Cancelled")

    const later = await addEvent("Cancelled Later", addDays(today, 7), { hidden: true })
    expect((await going(request("POST", { eventId: later, memberIds: [memberId], going: true }))).status).toBe(404)
    expect([...(await rowsFor(tonight)), ...(await rowsFor(later))]).toEqual([])
  })

  it("isn't in the list the public pages are made from, or in anybody's calendar", async () => {
    const hidden = await addEvent("Cancelled", addDays(today, 7), { hidden: true })
    expect((await getPublicEvents())!.map((event) => event.id)).not.toContain(hidden)
    const answer = await calendar(new Request(`https://ctj.example.com/calendar?event=${hidden}`))
    expect(answer.headers.get("location")).toBe("https://ctj.example.com/")
  })
})

describe("I'm coming", () => {
  it("can't be said about an event that's over", async () => {
    const [memberId] = await people(1)
    const past = await addEvent("Over", addDays(today, -5))
    const { status, body } = await reply(await going(request("POST", { eventId: past, memberIds: [memberId], going: true })))
    expect(status).toBe(409)
    expect(body).toMatchObject({ error: "This event is over.", code: "OVER" })
    expect(await rowsFor(past)).toEqual([])
  })
})

describe("a calendar entry", () => {
  it.each([
    ["checkin", "/attend"],
    ["retreat", "/retreat"],
  ])("for a %s leads back to %s", async (mode, page) => {
    const id = await addEvent("Soon", addDays(today, 7), { mode })
    const text = await (await calendar(new Request(`https://ctj.example.com/calendar?event=${id}`))).text()
    // Long lines are folded in a calendar file.
    expect(text.replace(/\r\n /g, "")).toContain(`URL:https://ctj.example.com${page}?event=${id}`)
  })

  it("that couldn't be made goes back to the event, not to the front page as if there were none", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("connection reset")))
    try {
      const answer = await calendar(new Request(`https://ctj.example.com/calendar?event=${app.todayEventId}`))
      expect(answer.headers.get("location")).toBe(`https://ctj.example.com/attend?event=${app.todayEventId}`)
    } finally {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    }
  })
})

describe("the people a phone remembers", () => {
  it("are four at most, and the ones who used it last", async () => {
    const five = await people(5)
    for (const id of five) await remember(request("POST", { memberIds: [id] }))
    expect(await rememberedIds()).toEqual(five.slice(1).reverse())
  })

  it("can be forgotten one by one or together, and the others stay", async () => {
    const [ana, ben, carla] = await people(3)
    await remember(request("POST", { memberIds: [ana, ben, carla] }))
    await forget(request("DELETE", undefined, { url: `/?memberId=${ana}&memberId=${carla}` }))
    expect(await rememberedIds()).toEqual([ben])
    await forget(request("DELETE", undefined, { url: `/?memberId=${ben}` }))
    expect(cookieValue("ctj_people")).toBeUndefined()
  })

  it("are nobody when the cookie was changed by hand, even by one letter", async () => {
    const [ana, ben] = await people(2)
    await remember(request("POST", { memberIds: [ana] }))
    const [payload, signature] = cookieValue("ctj_people")!.split(".")
    const forged = Buffer.from(ben).toString("base64url")
    const oneOff = (signature[0] === "A" ? "B" : "A") + signature.slice(1)
    for (const value of [`${forged}.${signature}`, `${payload}.${oneOff}`, `${payload}.`, payload]) {
      jar.set("ctj_people", value)
      expect(await rememberedIds(), value).toEqual([])
    }
  })
})

describe("the arrival number on a pass", () => {
  it("is how many had come by then, and stays that however many come later", async () => {
    const [ana, ben, carla] = await people(3)
    const event = await addEvent("Counting", today)
    const arrive = async (id: string) => (await reply(await checkIn(request("POST", { eventId: event, memberIds: [id] })))).body.passes[0].arrival
    expect([await arrive(ana), await arrive(ben), await arrive(carla)]).toEqual([1, 2, 3])
    expect(await arrive(ana)).toBe(1)
  })
})
