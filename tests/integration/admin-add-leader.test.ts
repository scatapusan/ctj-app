import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import type { LeaderToBe, MaybeSame } from "@/lib/api-types"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as invite } from "@/app/api/admin/invite/route"
import { GET as readLog } from "@/app/api/admin/log/route"

/**
 * Making someone a leader when the email isn't one we have. They may still be
 * on file, and two records of one person can't be joined again.
 */
const app = startApp()
const signIn = (email: string, pin: string) => login(request("POST", { email, pin }))
const add = async (body: Record<string, unknown>) => reply(await invite(request("POST", { role: "core", ...body })))
const named = (last: string) =>
  app.sql<{ id: string; email: string; is_youth_ya_core: boolean; is_guest: boolean }>(
    "select id, email, is_youth_ya_core, is_guest from members where last_name = $1 order by created_at",
    [last],
  )

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await signIn("admin@example.com", "2468")
})

describe("someone on file under another email", () => {
  const HANNAH = { email: "hannah.p@gmail.com", firstName: "hannah", lastName: "Pascual" }

  it("is pointed out, with what an admin needs to recognize them, and nothing is made", async () => {
    const { status, body } = await add(HANNAH)
    expect(status).toBe(409)
    expect(body.code).toBe("MAYBE_SAME")
    const [who] = body.people as (LeaderToBe & MaybeSame)[]
    expect(who).toMatchObject({ name: "Hannah Pascual", age: 19, email: "hannah.pascual@example.com", lastSeen: { name: "Christmas Fellowship" } })
    expect(await named("Pascual")).toEqual([expect.objectContaining({ email: "hannah.pascual@example.com", is_youth_ya_core: false })])
  })

  it("gets access on the record they have, and keeps their email unless the admin says so", async () => {
    const [{ id: memberId }] = await named("Pascual")
    // Not before a yes. This is where a fifteen-year-old's age is shown.
    expect((await add({ ...HANNAH, memberId })).body).toMatchObject({ code: "EXISTS", person: { memberId, age: 19 } })
    expect((await named("Pascual"))[0].is_youth_ya_core).toBe(false)

    const { status, body } = await add({ ...HANNAH, memberId, confirm: true, changeEmail: false })
    expect([status, body.email]).toEqual([200, "hannah.pascual@example.com"])
    expect(await named("Pascual")).toEqual([{ id: memberId, email: "hannah.pascual@example.com", is_youth_ya_core: true, is_guest: false }])
  })

  it("can have it changed to the typed one, and signs in with that", async () => {
    const [{ id: memberId }] = await named("Ocampo")
    await app.sql("update members set is_youth_ya_core = false, pin = '1234' where id = $1", [memberId])
    const { body } = await add({ email: "Migs@Gmail.com", firstName: "Migs", lastName: "Ocampo", memberId, confirm: true, changeEmail: true })
    expect(body).toMatchObject({ ok: true, email: "migs@gmail.com", pin: expect.stringMatching(/^\d{6}$/) })
    expect(await named("Ocampo")).toHaveLength(1)
    expect((await reply(await readLog())).body.entries.slice(0, 2).map((entry: { action: string }) => entry.action)).toEqual(["invite_leader", "change_email"])
    expect((await signIn("migs@gmail.com", body.pin)).status).toBe(200)
  })

  it("never hands the access to whoever has the typed email", async () => {
    const [{ id: memberId }] = await named("Lazaro")
    const { status, body } = await add({ email: "kyla.evangelista@example.com", memberId, confirm: true, changeEmail: true })
    expect([status, body.error]).toEqual([409, "Someone else already uses that email."])
    for (const last of ["Lazaro", "Evangelista"]) expect((await named(last))[0].is_youth_ya_core).toBe(false)
  })

  it("becomes a member if they were a guest, with the typed email, because they have none to keep", async () => {
    const { body: asked } = await add({ email: "jomar@gmail.com", firstName: "Jomar", lastName: "Reyes" })
    expect(asked.people[0]).toMatchObject({ name: "Jomar Reyes", email: null })
    const { memberId } = asked.people[0]
    expect((await add({ email: "jomar@gmail.com", memberId, confirm: true })).body.email).toBe("jomar@gmail.com")
    expect(await named("Reyes")).toEqual([{ id: memberId, email: "jomar@gmail.com", is_youth_ya_core: true, is_guest: false }])
  })
})

describe("someone new", () => {
  it("with the name of a person on file is added once the admin says it isn't them", async () => {
    const other = { email: "other.sofia@gmail.com", firstName: "Sofia", lastName: "Manalo" }
    expect((await add(other)).body.code).toBe("MAYBE_SAME")
    expect((await add({ ...other, sure: true })).body.pin).toMatch(/^\d{6}$/)
    expect(await named("Manalo")).toHaveLength(2)
  })
})
