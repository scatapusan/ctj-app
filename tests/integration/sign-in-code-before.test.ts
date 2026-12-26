import { beforeEach, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, request, startApp } from "./app"
import { __resetRateLimit } from "@/lib/rate-limit"
import { CODE_COOKIE } from "@/lib/sign-in-code"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as ask, PUT as type } from "@/app/api/admin/login/code/route"
import { GET as people } from "@/app/api/admin/members/route"
import { POST as choosePin } from "@/app/api/admin/new-pin/route"

/** Before the December updates have run, the database can't count, keeps PINs as typed and has no log. Codes work all the same. */
const app = startApp({ skip: ["20261225", "20261226"], mail: true })
const BEA = "bea.santiago@example.com"

async function codeFor(email: string) {
  const before = app.letters().length
  expect((await ask(request("POST", { email }))).status).toBe(200)
  await vi.waitFor(() => expect(app.letters().length).toBe(before + 1))
  return app.letters().at(-1)!.subject.slice(0, 6)
}
const typeIn = async (code: string) => (await type(request("PUT", { code }))).status

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

it("lets a leader in once, and lets them choose a PIN", async () => {
  await app.sql("update members set pin = '1234' where email = $1", [BEA])
  const code = await codeFor(BEA)
  const asked = cookieValue(CODE_COOKIE)!
  expect(await typeIn(code)).toBe(200)
  expect((await choosePin(request("POST", { newPin: "739155" }))).status).toBe(200)
  expect((await people()).status).toBe(200)

  clearCookies()
  jar.set(CODE_COOKIE, asked)
  expect(await typeIn(code)).toBe(410)
  expect((await login(request("POST", { email: BEA, pin: "739155" }))).status).toBe(200)
})

it("still stops after five tries", async () => {
  const code = await codeFor("core@example.com")
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0")
  const statuses = []
  for (let i = 0; i < 5; i++) statuses.push(await typeIn(wrong))
  expect([...statuses, await typeIn(code)]).toEqual([401, 401, 401, 401, 410, 410])
})
