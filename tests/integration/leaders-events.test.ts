import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as createEvent } from "@/app/api/admin/events/route"

const app = startApp()
const today = manilaDay()
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))
const eventNamed = async (name: string) => (await app.sql("select * from events where name = $1", [name]))[0]
const create = async (body: Record<string, unknown>) => reply(await createEvent(request("POST", body)))

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("an event whose reply got lost", () => {
  const form = () => ({ id: randomUUID(), name: "January Fellowship", event_date: addDays(today, 23), start_time: "15:00", location: "2nd floor" })

  it("is made once, and has what the form said last", async () => {
    await asCore()
    const typed = form()
    expect((await create(typed)).body.event.id).toBe(typed.id)
    const again = await create({ ...typed, location: "Covered court" })
    expect(again.status).toBe(200)
    expect(again.body.event).toMatchObject({ id: typed.id, location: "Covered court", startTime: "15:00:00", phase: "upcoming" })
    expect(await app.sql("select location from events where name = 'January Fellowship'")).toEqual([{ location: "Covered court" }])
  })

  it("can't be a way into an event the form didn't make", async () => {
    await asCore()
    const before = await eventNamed("Worship Night")
    const { status, body } = await create({ ...form(), id: before.id })
    expect(status).toBe(409)
    expect(body.error).toMatch(/open it from Events/)
    expect(await eventNamed("Worship Night")).toEqual(before)
  })

  it("can't be a core leader's way into a retreat, even one made a minute ago", async () => {
    await asAdmin()
    const retreat = { ...form(), name: "Encounter Retreat", registration_mode: "retreat" }
    expect((await create(retreat)).status).toBe(200)
    const before = await eventNamed("Encounter Retreat")
    await asCore()
    expect((await create({ ...form(), id: retreat.id })).status).toBe(409)
    expect(await eventNamed("Encounter Retreat")).toEqual(before)
  })

  it("still works from a page that was open before the app was updated, which sends no id", async () => {
    await asCore()
    const { status, body } = await create({ name: "March Fellowship", event_date: addDays(today, 80) })
    expect(status).toBe(200)
    expect(body.event.id).toMatch(/^[0-9a-f-]{36}$/)
  })
})
