import { beforeEach, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
// The real thing, only counted.
vi.mock("@/lib/pin-server", { spy: true })
vi.mock("@/lib/mail", { spy: true })
vi.mock("@/lib/throttle", { spy: true })

import { clearCookies, request, startApp } from "./app"
import { checkMail } from "@/lib/mail"
import { verifyPinServer } from "@/lib/pin-server"
import { peekThrottle, throttle } from "@/lib/throttle"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as ask, PUT as type } from "@/app/api/admin/login/code/route"

/**
 * A stranger with a stopwatch. Whatever takes time is done for every email, a
 * leader's or not, or the wait would tell them which is which.
 */
const app = startApp({ mail: true })
const EMAILS = ["core@example.com", "hannah.pascual@example.com", "nobody@example.com", "bea.santiago@example.com"]
const slow = [verifyPinServer, checkMail, throttle, peekThrottle].map((one) => vi.mocked(one))
const work = () => slow.map((one) => one.mock.calls.length)

beforeEach(async () => {
  clearCookies()
  await app.sql("delete from auth_throttle")
  // A leader who never chose a PIN.
  await app.sql("update members set pin = '1234' where email = 'bea.santiago@example.com'")
})

it("does the same work for a wrong PIN, whoever's email it is", async () => {
  for (const email of EMAILS) {
    vi.clearAllMocks()
    expect((await login(request("POST", { email, pin: "9999" }))).status).toBe(401)
    expect(work(), email).toEqual([1, 0, 3, 0])
  }
  // Somebody's PIN is always compared, and it never lets anyone else in with it.
  expect((await login(request("POST", { email: "nobody@example.com", pin: "2468" }))).status).toBe(401)
  expect((await login(request("POST", { email: "bea.santiago@example.com", pin: "2468" }))).status).toBe(401)
})

it("does the same work to send a code, and to refuse one", async () => {
  for (const email of EMAILS) {
    clearCookies()
    vi.clearAllMocks()
    expect((await ask(request("POST", { email }))).status).toBe(200)
    expect(work(), email).toEqual([0, 1, 3, 0])
    vi.clearAllMocks()
    // One in a million that it's right.
    expect((await type(request("PUT", { code: "000000" }))).status).toBe(401)
    expect(work(), email).toEqual([0, 0, 2, 2])
  }
})
