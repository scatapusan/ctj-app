import { expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { cookieValue, request, startApp } from "./app"
import { SESSION_COOKIE } from "@/lib/admin-session"
import { POST as login } from "@/app/api/admin/login/route"

/**
 * Without the database updates: there the database itself still takes 1234 for
 * a PIN, so nothing but the route is in the way.
 */
const app = startApp({ skip: ["20261225"] })

it("a leader who never chose a PIN can't sign in with 1234, and neither can anyone who knows their email", async () => {
  const [leader] = await app.sql<{ id: string; email: string }>(
    "update members set pin = '1234' where email = 'bea.santiago@example.com' and is_youth_ya_core returning id, email",
  )
  const [{ accepted }] = await app.sql<{ accepted: boolean }>("select verify_pin($1, '1234') as accepted", [leader.id])
  expect(accepted).toBe(true)

  expect((await login(request("POST", { email: leader.email, pin: "1234" }))).status).toBe(401)
  expect(cookieValue(SESSION_COOKIE)).toBeUndefined()
})
