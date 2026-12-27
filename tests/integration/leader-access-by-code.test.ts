import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, codeInTheLast, cookieValue, reply, request, startApp, withId } from "./app"
import { SENT_COOKIE } from "@/lib/code-sent"
import { __resetRateLimit } from "@/lib/rate-limit"
import { CODE_COOKIE } from "@/lib/sign-in-code"
import { POST as invite } from "@/app/api/admin/invite/route"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as ask, PUT as type } from "@/app/api/admin/login/code/route"
import { GET as mailStatus, POST as sendTest } from "@/app/api/admin/mail/route"
import { PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"

/** Giving someone leader access where codes go out by email: there's no PIN to pass on. */
const app = startApp({ mail: true })
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const pinOf = async (email: string) => (await app.sql<{ pin: string }>("select pin from members where email = $1", [email]))[0].pin

async function signInByCode(email: string) {
  clearCookies()
  const before = app.letters().length
  await ask(request("POST", { email }))
  await vi.waitFor(() => expect(app.letters().length).toBe(before + 1))
  return reply(await type(request("PUT", { code: codeInTheLast(app) })))
}

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await asAdmin()
})

describe("a new leader", () => {
  it("who isn't on file gets no PIN, and comes in with a code", async () => {
    const { status, body } = await reply(await invite(request("POST", { email: "tala@example.com", role: "core", firstName: "Tala", lastName: "Bagong" })))
    expect([status, body]).toEqual([200, { ok: true, email: "tala@example.com", role: "core", pin: null }])
    expect(await pinOf("tala@example.com")).toBe("1234")
    expect(await signInByCode("tala@example.com")).toEqual({ status: 200, body: { ok: true, role: "core" } })
  })

  it("who never chose one gets none either, whichever way they're made a leader", async () => {
    const [sofia] = await app.sql<{ id: string }>("select id from members where email = 'sofia.manalo@example.com'")
    expect((await reply(await changePerson(request("PATCH", { action: "toggleCore", value: true }), withId(sofia.id)))).body).toEqual({ ok: true })
    const invited = await reply(await invite(request("POST", { email: "hannah.pascual@example.com", role: "admin", confirm: true })))
    expect(invited.body).toMatchObject({ ok: true, pin: null })
    for (const [email, role] of [["sofia.manalo@example.com", "core"], ["hannah.pascual@example.com", "admin"]]) {
      expect(await pinOf(email)).toBe("1234")
      expect((await signInByCode(email)).body).toEqual({ ok: true, role })
    }
  })

  it("who had a PIN for their own page has none now, because this one would open everybody's", async () => {
    const [noel] = await app.sql<{ id: string }>("update members set pin = '7351' where email = 'noel.batungbakal@example.com' returning id")
    expect((await reply(await changePerson(request("PATCH", { action: "toggleCore", value: true }), withId(noel.id)))).body).toEqual({ ok: true })
    expect(await pinOf("noel.batungbakal@example.com")).toBe("1234")
    clearCookies()
    expect((await login(request("POST", { email: "noel.batungbakal@example.com", pin: "7351" }))).status).toBe(401)
    expect((await signInByCode("noel.batungbakal@example.com")).body).toEqual({ ok: true, role: "core" })
  })

  it("gets a PIN to be given after all while no email gets through, whichever way they're made a leader", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const works = process.env.MAIL_URL!
    // Somebody has changed the password of that Gmail. A minute ago it still worked, and that isn't taken for granted for longer.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 2 * 60_000 })
    vi.stubEnv("MAIL_URL", works.replace(":demo@", ":old@"))

    const [princess] = await app.sql<{ id: string }>("select id from members where email = 'princess.abad@example.com'")
    const given = {
      "princess.abad@example.com": await reply(await changePerson(request("PATCH", { action: "toggleCore", value: true }), withId(princess.id))),
      "gabriel.lazaro@example.com": await reply(await invite(request("POST", { email: "gabriel.lazaro@example.com", role: "core", confirm: true }))),
      "luz@example.com": await reply(await invite(request("POST", { email: "luz@example.com", role: "core", firstName: "Luz", lastName: "Bagong" }))),
    }
    for (const [email, { status, body }] of Object.entries(given)) {
      expect([status, body.pin], email).toEqual([200, expect.stringMatching(/^\d{6}$/)])
      clearCookies()
      expect((await login(request("POST", { email, pin: body.pin }))).status, email).toBe(200)
    }

    vi.useRealTimers()
    vi.stubEnv("MAIL_URL", works)
    log.mockRestore()
  })

  it("can still be given a PIN by an admin, for when their email doesn't work", async () => {
    const [bea] = await app.sql<{ id: string }>("select id from members where email = 'bea.santiago@example.com'")
    const { body } = await reply(await changePerson(request("PATCH", { action: "resetPin" }), withId(bea.id)))
    expect(body.pin).toMatch(/^\d{6}$/)
  })
})

describe("My page, for a leader without a PIN", () => {
  it("sends them to the console on the phone they're signed in on, and says nothing about it anywhere else", async () => {
    const [{ id: memberId }] = await app.sql<{ id: string }>("update members set pin = '1234' where email = 'miguel.ocampo@example.com' returning id")
    const asks = async () => (await reply(await setupPin(request("POST", { memberId })))).body
    // Signed in as Andrea, which isn't the same. That leaders can sign in with a code is said to whoever has to ask one.
    expect(await asks()).toEqual({ needed: true, asks: [], askLeader: true, codes: true })
    await signInByCode("miguel.ocampo@example.com")
    expect(await asks()).toEqual({ needed: true, asks: [], askLeader: true, codes: true, inConsole: true })
    clearCookies()
    expect(await asks()).toEqual({ needed: true, asks: [], askLeader: true, codes: true })
  })
})

describe("Admin tools", () => {
  it("says that codes are on, and really sends a test to whoever asks", async () => {
    expect((await reply(await mailStatus())).body).toEqual({ on: true, from: "ctj.marikina@example.com", missing: null })
    expect(await reply(await sendTest())).toEqual({ status: 200, body: { to: "admin@example.com" } })
    expect(app.letters().at(-1)).toMatchObject({ to: "admin@example.com", subject: "Codes by email are working" })
  })

  it("says what to do when the app password has stopped working", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {})
    const works = process.env.MAIL_URL!
    vi.stubEnv("MAIL_URL", works.replace(":demo@", ":old@"))
    expect(await reply(await sendTest())).toMatchObject({ status: 502, body: { error: expect.stringContaining("Make a new app password") } })
    vi.stubEnv("MAIL_URL", works)
    log.mockRestore()
  })

  it("says that they're off where nobody has set up email, and then no code can be asked for", async () => {
    const works = process.env.MAIL_URL!
    vi.stubEnv("MAIL_URL", "")
    vi.stubEnv("MAIL_FROM", "")
    expect((await reply(await mailStatus())).body).toEqual({ on: false, from: null, missing: null })
    expect((await sendTest()).status).toBe(409)
    expect(await reply(await ask(request("POST", { email: "core@example.com" })))).toEqual({
      status: 409,
      body: { error: "Codes by email aren't set up here. Use your PIN." },
    })
    expect([cookieValue(CODE_COOKIE), cookieValue(SENT_COOKIE)]).toEqual([undefined, undefined])
    vi.stubEnv("MAIL_URL", works)
    vi.stubEnv("MAIL_FROM", "ctj.marikina@example.com")
  })
})
