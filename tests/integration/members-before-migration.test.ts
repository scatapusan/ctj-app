import { randomUUID } from "node:crypto"
import { beforeEach, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"
import { PATCH as change, POST as signUp } from "@/app/api/attend/retreat-register/route"

/**
 * The weeks in which the new app runs on the old database. A sign-up can't keep
 * its birthday yet, an event has no start time, and only the server's own memory
 * counts wrong answers.
 */
const app = startApp({ skip: ["20261225", "20261226"] })
const today = manilaDay()

const addRetreat = async (day: string) =>
  (
    await app.sql<{ id: string }>("insert into events (name, event_date, registration_mode) values ('Camp', $1, 'retreat') returning id", [day])
  )[0].id
const form = (eventId: string, over: Record<string, unknown> = {}) => ({
  eventId,
  clientId: randomUUID(),
  member: { first_name: "Migoy", last_name: "Ramos" },
  retreat: { birthdate: "2013-04-04", category: "youth", guardian_name: "Lorna", guardian_contact: "0918 700 1111" },
  privacyConsent: true,
  guardianConsent: true,
  ...over,
})
const send = async (body: unknown) => reply(await signUp(request("POST", body)))
const signUps = (event: string) =>
  app.sql("select a.*, m.id as person from attendance a join members m on m.id = a.member_id where event_id = $1", [event])

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

it("signs up a family member twice over a lost reply, and lets them change their answers", async () => {
  const camp = await addRetreat(addDays(today, 20))
  const first = form(camp)
  expect((await send(first)).status).toBe(200)
  const corrected = { ...first.retreat, guardian_contact: "0918 700 2222" }
  expect((await send({ ...first, retreat: corrected })).status).toBe(200)
  const [row, ...more] = await signUps(camp)
  expect(more).toEqual([])
  expect(row).toMatchObject({ status: "registered", guardian_contact: "0918 700 2222" })

  const fix = async (retreat: object) => (await change(request("PATCH", { eventId: camp, memberId: row.person, retreat }))).status
  expect(await fix({ ...corrected, birthdate: "2013-05-05", guardian_contact: "0999 000 0000" })).toBe(403)
  expect(await fix({ ...corrected, guardian_contact: "0918 700 3333" })).toBe(200)
  expect((await signUps(camp))[0]).toMatchObject({ guardian_contact: "0918 700 3333" })
})

it("puts a walk-in on the day of a retreat that's over, at noon when we don't know when it began", async () => {
  const day = addDays(today, -40)
  const past = await addRetreat(day)
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
  expect((await send(form(past, { walkIn: true, member: { first_name: "Late", last_name: "Comer" } }))).status).toBe(200)
  const noon = new Date(`${day}T12:00:00+08:00`)
  expect((await signUps(past))[0]).toMatchObject({ status: "attended", attended_at: noon, checked_in_at: noon })
})

it("still wants two things before a first PIN, and stops guesses from one address", async () => {
  const [who] = await app.sql<{ id: string; birthdate: string; contact_number: string }>(
    "select id, birthdate::text, contact_number from members where email = 'alyssa.concepcion@example.com'",
  )
  const choose = async (memberId: string, birthdate: string, ip?: string) =>
    (await setupPin(request("POST", { memberId, birthdate, mobileLast4: who.contact_number.slice(-4), newPin: "4829" }, { ip }))).status

  const [grace] = await app.sql<{ id: string }>("select id from members where email = 'grace.atienza@example.com'")
  expect(await choose(grace.id, "2006-01-01")).toBe(403)

  const others = await app.sql<{ id: string }>("select id from members where pin = '1234' and birthdate is not null and contact_number is not null and id <> $1 limit 10", [who.id])
  const ip = "203.0.113.200"
  const statuses: number[] = []
  for (let i = 0; i < 31; i++) statuses.push(await choose(others[i % 10].id, "1999-09-09", ip))
  expect(statuses[29]).toBe(403)
  expect(statuses[30]).toBe(429)
  expect(await choose(who.id, who.birthdate, ip)).toBe(429)
  expect(await choose(who.id, who.birthdate)).toBe(200)
})
