import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, request, startApp, withId } from "./app"
import { decodeSession, encodeSession, SESSION_COOKIE } from "@/lib/admin-session"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as people } from "@/app/api/admin/members/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"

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

describe("trying to sign in", () => {
  it("over and over from one place runs out, even with another email each time", async () => {
    const ip = "203.0.113.7"
    for (let i = 0; i < 40; i++) expect((await signIn({ email: `guess${i}@example.com`, pin: "0000" }, ip)).status).toBe(401)
    expect((await signIn(CORE, ip)).status).toBe(429)
    expect((await signIn(CORE)).status).toBe(200)
  })
})
