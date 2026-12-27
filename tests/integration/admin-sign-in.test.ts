import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, reply, request, startApp, withId } from "./app"
import type { DoorResponse } from "@/lib/api-types"
import { decodeSession, encodeSession, SESSION_COOKIE } from "@/lib/admin-session"
import { __resetRateLimit } from "@/lib/rate-limit"
import { GET as door, POST as tapIn } from "@/app/api/admin/checkin/route"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { GET as events } from "@/app/api/admin/events/route"
import { GET as home } from "@/app/api/admin/home/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as me } from "@/app/api/admin/me/route"
import { GET as people } from "@/app/api/admin/members/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"
import { GET as prayers } from "@/app/api/admin/prayers/route"
import { POST as screenOpens } from "@/app/api/admin/screen/route"

/** What a leader's sign-in holds up against. */
const app = startApp()
const CORE = { email: "core@example.com", pin: "1357" }
const signIn = (who = CORE, ip?: string) => login(request("POST", who, { ip }))
const openHannah = async () => {
  const [{ id }] = await app.sql<{ id: string }>("select id from members where email = 'hannah.pascual@example.com'")
  return (await person(request("GET"), withId(id))).status
}

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})
afterEach(() => vi.useRealTimers())

describe("a leader's cookie", () => {
  it("can't be edited to get past the PIN", async () => {
    await signIn()
    const session = decodeSession(cookieValue(SESSION_COOKIE))!
    // A phone left signed in since yesterday: the PIN is needed again.
    const stale = encodeSession({ ...session, pinAt: session.pinAt! - 13 * 3600 })
    jar.set(SESSION_COOKIE, stale)
    expect(await openHannah()).toBe(401)

    // Whoever holds it changes the time by hand, and keeps the old signature.
    const [payload, signature] = stale.split(".")
    const edited = { ...JSON.parse(Buffer.from(payload, "base64url").toString()), pinAt: Math.floor(Date.now() / 1000) }
    jar.set(SESSION_COOKIE, `${Buffer.from(JSON.stringify(edited)).toString("base64url")}.${signature}`)
    expect(await openHannah()).toBe(403)
  })

  it("can't be edited to turn a core leader into an admin either", async () => {
    await signIn()
    const [payload, signature] = cookieValue(SESSION_COOKIE)!.split(".")
    const edited = { ...JSON.parse(Buffer.from(payload, "base64url").toString()), role: "admin" }
    expect(decodeSession(`${Buffer.from(JSON.stringify(edited)).toString("base64url")}.${signature}`)).toBeNull()
    expect(decodeSession(cookieValue(SESSION_COOKIE))).toMatchObject({ role: "core" })
  })

  it("stops working 100 days after the last visit, and not before the next event", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const start = Date.now()
    await signIn()
    vi.setSystemTime(start + 99 * 24 * 60 * 60 * 1000)
    expect((await people()).status).toBe(200)
    vi.setSystemTime(start + 101 * 24 * 60 * 60 * 1000)
    expect((await people()).status).toBe(403)
  })
})

describe("the laptop with the big screen, in front of everybody", () => {
  const doorOf = async (more = "") => (await reply(await door(request("GET", undefined, { url: `/?eventId=${app.todayEventId}${more}` })))) as { status: number; body: DoorResponse }

  it("opens nothing else until somebody types a PIN", async () => {
    await signIn()
    expect(await openHannah()).toBe(200)
    expect((await screenOpens()).status).toBe(200)
    // "Close", People, a page, the prayers.
    for (const answer of [await home(), await people(), await prayers(), await disciples()]) {
      expect(await reply(answer)).toMatchObject({ status: 401, body: { code: "PIN_NEEDED" } })
    }
    expect(await openHannah()).toBe(401)
    // Loading it again changes nothing.
    expect((await screenOpens()).status).toBe(200)
    expect((await confirmPin(request("POST", { pin: "0000" }))).status).toBe(401)
    expect((await people()).status).toBe(401)
    expect((await confirmPin(request("POST", { pin: "1357" }))).status).toBe(200)
    expect([(await home()).status, await openHannah()]).toEqual([200, 200])
  })

  it("still gets what it shows, and no more than that", async () => {
    await signIn()
    const all = (await doorOf()).body.people
    await screenOpens()
    expect((await events()).status).toBe(200)
    // Not the door, with everybody's names on it.
    expect(await doorOf()).toMatchObject({ status: 401, body: { code: "PIN_NEEDED" } })
    expect((await doorOf("&light=1")).status).toBe(200)
    const { status, body } = await doorOf("&screen=1")
    expect(status).toBe(200)
    expect(body.people.length).toBeGreaterThan(0)
    expect(body.people.length).toBeLessThan(all.length)
    for (const one of body.people) {
      expect(one).toMatchObject({ state: "attended", photoUrl: null, lastSeen: null, birthday: false })
      expect(one.lastName.length).toBeLessThanOrEqual(1)
    }
    // A tap that waited for signal on that laptop still arrives.
    const { memberId } = all.find((one) => one.state === "none")!
    expect((await tapIn(request("POST", { eventId: app.todayEventId, memberId }))).status).toBe(200)
    await app.sql("delete from attendance where member_id = $1 and event_id = $2", [memberId, app.todayEventId])
  })

  it("says that it's the big screen that asks, so that the box can say so too", async () => {
    await signIn()
    await screenOpens()
    expect((await reply(await people())).body).toMatchObject({ code: "PIN_NEEDED", screen: true })
  })

  it("isn't where anybody can lock its leader out of their own phone", async () => {
    await signIn()
    await screenOpens()
    // A kid taps Close and guesses.
    const typed = async (pin: string) => (await confirmPin(request("POST", { pin }))).status
    for (let i = 0; i < 8; i++) expect(await typed("0000")).toBe(401)
    expect(await typed("1357")).toBe(429)
    // Paolo's own phone, where he signed in weeks ago.
    clearCookies()
    await signIn()
    expect(await typed("1357")).toBe(200)
  })

  it("stays closed when the sign-in is renewed in the same second", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    await signIn()
    vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60 * 1000)
    const before = cookieValue(SESSION_COOKIE)!
    await me(request("GET", undefined, { url: "/?look" }))
    expect(cookieValue(SESSION_COOKIE)).toBe(before)
    await screenOpens()
    // From any other page, a day later, it's renewed and closed all the same.
    vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60 * 1000)
    expect((await reply(await me(request("GET")))).body).toMatchObject({ authenticated: true, screen: true })
    expect(cookieValue(SESSION_COOKIE)).not.toBe(before)
    expect((await people()).status).toBe(401)
  })

  it("is only for leaders to open", async () => {
    expect((await screenOpens()).status).toBe(403)
  })
})

describe("trying to sign in", () => {
  it("over and over from one place runs out, even with another email each time", async () => {
    const ip = "203.0.113.7"
    for (let i = 0; i < 40; i++) expect((await signIn({ email: `guess${i}@example.com`, pin: "0000" }, ip)).status).toBe(401)
    expect((await signIn(CORE, ip)).status).toBe(429)
    expect((await signIn(CORE)).status).toBe(200)
  })
})
