import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as home } from "@/app/api/admin/home/route"
import { GET as door, POST as mark } from "@/app/api/admin/checkin/route"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { GET as events, POST as createEvent } from "@/app/api/admin/events/route"
import { POST as closeDoor } from "@/app/api/admin/events/[id]/door/route"
import { GET as recap } from "@/app/api/admin/events/[id]/recap/route"
import { DELETE as takeBack, GET as followUps, POST as logFollowUp } from "@/app/api/admin/follow-ups/route"
import { DELETE as deletePerson, GET as person } from "@/app/api/admin/members/[id]/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"
import { POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as register } from "@/app/api/attend/register/route"
import { POST as lookup } from "@/app/api/attend/lookup/route"

/**
 * The database updates are meant to be run before the new app goes live
 * (docs/update-december-2026.md), but they wait for someone to paste them into
 * Supabase. This is the app when nobody has, and it has to get a fellowship
 * through the door.
 */
const app = startApp({ skip: ["20261225", "20261226"] })
const id = async (email: string) =>
  (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
})

describe("before the database updates are applied", () => {
  it("still closes the starter-PIN hole", async () => {
    const memberId = await id("alyssa.concepcion@example.com")
    expect((await openProfile(request("POST", { memberId, pin: "1234" }))).status).toBe(409)
    const [{ birthdate, contact_number }] = await app.sql("select birthdate::text, contact_number from members where id = $1", [memberId])
    const claim = { memberId, birthdate, mobileLast4: contact_number.slice(-4), newPin: "4829" }
    expect((await setupPin(request("POST", claim))).status).toBe(200)
    expect((await openProfile(request("POST", { memberId, pin: "4829" }))).status).toBe(200)
  })

  it("still limits PIN guesses, as well as one server can", async () => {
    const memberId = await id("marco.salonga@example.com")
    const statuses: number[] = []
    for (let i = 0; i < 12; i++) statuses.push((await openProfile(request("POST", { memberId, pin: "0101" }))).status)
    expect(statuses.at(-1)).toBe(429)
  })

  it("runs the door", async () => {
    const list = await reply(await door(request("GET", undefined, { url: `/?eventId=${app.todayEventId}` })))
    expect(list.status).toBe(200)
    expect(list.body.canSaveHeadcount).toBe(false)
    expect((await mark(request("POST", { eventId: app.todayEventId, memberId: await id("kyla.evangelista@example.com") }))).status).toBe(200)
    const face = { eventId: app.todayEventId, clientId: randomUUID(), member: { first_name: "Bagong", last_name: "Mukha" }, invitedBy: "Bea" }
    expect((await newFace(request("POST", face))).status).toBe(200)
  })

  it("checks people in, known and new", async () => {
    expect((await reply(await lookup(request("POST", { query: "hannah.pascual@example.com" })))).body.people).toHaveLength(1)
    expect((await checkIn(request("POST", { eventId: app.todayEventId, memberIds: [await id("sofia.manalo@example.com")] }))).status).toBe(200)
    const card = {
      eventId: app.todayEventId,
      clientId: randomUUID(),
      member: { first_name: "Una", last_name: "Beses", birthdate: "2001-01-01" },
      privacyConsent: true,
      invitedBy: "Bea",
    }
    expect((await register(request("POST", card))).status).toBe(200)
  })

  it("creates an event, leaving out the time and place it can't keep yet", async () => {
    const wanted = { name: "March Fellowship", event_date: addDays(manilaDay(), 90), start_time: "15:00", location: "CTJ" }
    const { status, body } = await reply(await createEvent(request("POST", wanted)))
    expect(status).toBe(200)
    expect(body.event).toMatchObject({ name: "March Fellowship", startTime: null, location: null })
    expect((await reply(await events())).body.hasDetails).toBe(false)
  })

  it("shows the recap when the door closes, and says the number wasn't kept", async () => {
    expect((await reply(await closeDoor(request("POST", { headcount: 12 }), withId(app.todayEventId)))).body).toEqual({ ok: true, saved: false })
    expect((await recap(request("GET"), withId(app.todayEventId))).status).toBe(200)
  })

  it("lists new faces, and explains why taps can't be saved yet", async () => {
    const { status, body } = await reply(await followUps())
    expect(status).toBe(200)
    expect(body.enabled).toBe(false)
    expect(body.firstTimers.length).toBeGreaterThan(0)
    const tap = await reply(await logFollowUp(request("POST", { memberId: body.firstTimers[0].memberId, action: "messaged" })))
    expect(tap.status).toBe(409)
    expect(tap.body.error).toMatch(/database update/)
    expect((await takeBack(request("DELETE", { id: randomUUID() }))).status).toBe(409)
  })

  it("tells an admin what's waiting, on the home screen", async () => {
    const { status, body } = await reply(await home())
    expect(status).toBe(200)
    expect(body.checks.map((check: { id: string }) => check.id)).toContain("migration")
  })

  it("opens and erases a person", async () => {
    const memberId = await id("denise.aguinaldo@example.com")
    expect((await reply(await person(request("GET"), withId(memberId)))).body.member.invited_by).toBeNull()
    expect((await deletePerson(request("DELETE"), withId(memberId))).status).toBe(200)
  })
})
