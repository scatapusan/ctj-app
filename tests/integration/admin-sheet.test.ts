import { randomUUID } from "node:crypto"
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
const { google, GoogleAuth } = await vi.hoisted(() => import("../helpers/google-sheet"))
vi.mock("google-auth-library", () => ({ GoogleAuth }))

import { clearCookies, reply, request, startApp, withId } from "./app"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as unmark, POST as mark } from "@/app/api/admin/checkin/route"
import { POST as newFace } from "@/app/api/admin/checkin/new/route"
import { DELETE as deletePerson, GET as person, PATCH as changePerson } from "@/app/api/admin/members/[id]/route"
import { POST as copyEverything } from "@/app/api/sheets/export/route"

/** On a busy computer the pretend Google takes longer than the usual second. */
const soon = (check: () => void) => vi.waitFor(check, { timeout: 5_000 })

/** The routes that write to the ministry's Google Sheet, with a sheet that lives in memory. */
const app = startApp()
const id = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id
/** A person's rows, as someone looking at the sheet would find them. */
const inMembers = (text: string) => google.see("Members").filter((row) => row.includes(text))
const inAttendance = (text: string) => google.see("Attendance").filter((row) => row.includes(text))

beforeAll(() => {
  vi.stubEnv("GOOGLE_SHEET_ID", "SHEET")
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "app@example.iam.gserviceaccount.com")
  vi.stubEnv("GOOGLE_PRIVATE_KEY", "not a key")
})
beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  google.reset()
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
  expect((await copyEverything()).status).toBe(200)
})

describe("copying everything", () => {
  it("lists the people who came, and nobody who only signed up", async () => {
    const rows = await app.sql<{ email: string; event: string; status: string }>(
      "select m.email, e.name as event, a.status from attendance a join members m on m.id = a.member_id join events e on e.id = a.event_id",
    )
    const signedUpOnly = rows.filter((row) => row.status === "registered")
    expect(signedUpOnly.length).toBeGreaterThan(1)
    for (const { email, event } of signedUpOnly) expect(google.see("Attendance").some((row) => row.includes(`${email}|${event}`))).toBe(false)
    expect(google.see("Attendance")).toHaveLength(1 + rows.length - signedUpOnly.length)
  })
})

describe("a tap that was taken back", () => {
  it("doesn't stay in the sheet, and nobody else's line goes with it", async () => {
    const before = google.see("Attendance")
    const eventId = app.todayEventId
    const [bea, marco] = [await id("bea.santiago@example.com"), await id("marco.salonga@example.com")]
    const tap = async (memberId: string) => (await reply(await mark(request("POST", { eventId, memberId })))).body
    const [wrong, right] = [await tap(bea), await tap(marco)]
    await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 2))
    expect((await unmark(request("DELETE", undefined, { url: `/?attendanceId=${wrong.attendanceId}` }))).status).toBe(200)
    await soon(() => expect(google.see("Attendance")).toEqual([...before, expect.stringMatching(/^Marco Salonga\|/)]))
    await unmark(request("DELETE", undefined, { url: `/?attendanceId=${right.attendanceId}` }))
    await soon(() => expect(google.see("Attendance")).toEqual(before))
  })

  describe("on a day when Google is busy", () => {
    const tapIn = async (memberId: string) => (await reply(await mark(request("POST", { eventId: app.todayEventId, memberId })))).body.attendanceId as string
    const undo = (attendanceId: string) => unmark(request("DELETE", undefined, { url: `/?attendanceId=${attendanceId}` }))
    const isAppend = (call: string) => call.endsWith(":append")

    it("leaves last month's line, of an event with the same name", async () => {
      const [{ name }] = await app.sql<{ name: string }>("select name from events where id = $1", [app.todayEventId])
      const [{ id: lastMonth }] = await app.sql<{ id: string }>("insert into events (name, event_date, registration_mode) values ($1, current_date - 30, 'checkin') returning id", [name])
      const bea = await id("bea.santiago@example.com")
      await app.sql("insert into attendance (event_id, member_id, checked_in_at, attended_at) values ($1, $2, now() - interval '30 days', now() - interval '30 days')", [lastMonth, bea])
      await copyEverything()
      const before = google.see("Attendance")
      expect(before.filter((row) => row.startsWith(`Bea Santiago|bea.santiago@example.com|${name}|`))).toHaveLength(1)
      vi.spyOn(console, "error").mockImplementation(() => {})
      google.refuseWhen(isAppend)
      await undo(await tapIn(bea))
      await soon(() => expect(google.sent.filter((call) => call.includes("'Attendance'!B:D"))).not.toEqual([]))
      expect(google.see("Attendance")).toEqual(before)
      await app.sql("delete from events where id = $1", [lastMonth])
    })

    it("takes a line out that only came in after the Undo", async () => {
      const before = google.see("Attendance")
      google.takesFor((call) => (isAppend(call) ? 150 : 0))
      await undo(await tapIn(await id("bea.santiago@example.com")))
      await soon(() => expect(google.sent.some((call) => call.includes("deleteDimension"))).toBe(true))
      expect(google.sent.some(isAppend)).toBe(true)
      expect(google.see("Attendance")).toEqual(before)
    })

    it("leaves them on it when they were tapped in again within the same minute, while the first Undo was on its way", async () => {
      const bea = await id("bea.santiago@example.com")
      const before = google.see("Attendance")
      const first = await tapIn(bea)
      await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 1))
      // An older turn is still in the way.
      const marco = await tapIn(await id("marco.salonga@example.com"))
      await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 2))
      google.takesFor(() => 60)
      await undo(marco)
      await undo(first)
      const again = await tapIn(bea)
      await new Promise((resolve) => setTimeout(resolve, 900))
      const theirs = () => google.see("Attendance").filter((row) => row.startsWith("Bea Santiago|") && !before.includes(row))
      expect(theirs().length).toBeGreaterThan(0)
      google.takesFor(() => 0)
      await copyEverything()
      expect(theirs()).toHaveLength(1)
      await undo(again)
      await copyEverything()
      expect(google.see("Attendance")).toEqual(before)
    })

    it("has one line for whoever is tapped in again before the first Undo is through, and none after a real Undo", async () => {
      const bea = await id("bea.santiago@example.com")
      const before = google.see("Attendance")
      const first = await tapIn(bea)
      await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 1))
      google.takesFor(() => 80)
      await undo(first)
      await new Promise((resolve) => setTimeout(resolve, 40))
      const again = await tapIn(bea)
      // The first line stayed, because she was back already, and hers came after it.
      await soon(() => expect(google.sent.filter(isAppend)).toHaveLength(2))
      await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 1))
      await new Promise((resolve) => setTimeout(resolve, 400))
      expect(google.see("Attendance")).toHaveLength(before.length + 1)
      google.takesFor(() => 0)
      await undo(again)
      await soon(() => expect(google.see("Attendance")).toEqual(before))
    })

    it("takes the right two out when two leaders undo at once", async () => {
      const before = google.see("Attendance")
      const tapped: string[] = []
      for (const email of ["bea.santiago@example.com", "marco.salonga@example.com", "princess.abad@example.com"]) {
        tapped.push(await tapIn(await id(email)))
        await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + tapped.length))
      }
      google.takesFor(() => 20)
      const princess = google.see("Attendance").at(-1)
      await Promise.all(tapped.slice(0, 2).map(undo))
      await soon(() => expect(google.see("Attendance")).toHaveLength(before.length + 1))
      await new Promise((resolve) => setTimeout(resolve, 100))
      expect(google.see("Attendance")).toEqual([...before, princess])
      google.takesFor(() => 0)
      await undo(tapped[2])
      await soon(() => expect(google.see("Attendance")).toEqual(before))
    })
  })
})

describe("deleting someone", () => {
  it("takes them out of both tabs before it says so", async () => {
    const memberId = await id("chloe.natividad@example.com")
    expect((await reply(await person(request("GET"), withId(memberId)))).body.sheet).toBe(true)
    expect(inMembers("chloe.natividad")).toHaveLength(1)
    expect(inAttendance("chloe.natividad").length).toBeGreaterThan(0)
    const others = google.see("Members").length - 1

    const { status, body } = await reply(await deletePerson(request("DELETE"), withId(memberId)))
    expect(status).toBe(200)
    expect(body.sheet).toBe("removed")
    expect([...inMembers("chloe"), ...inAttendance("chloe")]).toEqual([])
    expect(google.see("Members")).toHaveLength(others)
  })

  it("says when the sheet couldn't be reached, and copying everything finishes the job", async () => {
    const memberId = await id("adrian.pineda@example.com")
    google.refuseWhen((call) => call.includes("deleteDimension"))
    const { status, body } = await reply(await deletePerson(request("DELETE"), withId(memberId)))
    expect([status, body.ok, body.sheet]).toEqual([200, true, "left"])
    expect(await app.sql("select 1 from members where id = $1", [memberId])).toEqual([])
    expect(inMembers("adrian.pineda")).toHaveLength(1)

    google.refuseWhen(() => false)
    await copyEverything()
    expect([...inMembers("adrian.pineda"), ...inAttendance("adrian.pineda")]).toEqual([])
  })

  it("has nothing to say about a sheet when there isn't one", async () => {
    vi.stubEnv("GOOGLE_SHEET_ID", "")
    const memberId = await id("bianca.soriano@example.com")
    expect((await reply(await person(request("GET"), withId(memberId)))).body.sheet).toBe(false)
    expect((await reply(await deletePerson(request("DELETE"), withId(memberId)))).body.sheet).toBe("none")
    vi.stubEnv("GOOGLE_SHEET_ID", "SHEET")
  })
})

describe("someone whose email changes", () => {
  it("keeps one row, and is found by the new email when they're deleted", async () => {
    const memberId = await id("timothy.garciauy@example.com")
    const cameTo = inAttendance("timothy.garciauy").length
    expect(cameTo).toBeGreaterThan(0)
    await changePerson(request("PATCH", { action: "updateDetails", fields: { email: "tim.uy@example.com" } }), withId(memberId))
    await soon(() => expect(inMembers("tim.uy@example.com")).toHaveLength(1))
    expect(inAttendance("tim.uy@example.com")).toHaveLength(cameTo)
    expect([...inMembers("timothy.garciauy"), ...inAttendance("timothy.garciauy")]).toEqual([])

    await deletePerson(request("DELETE"), withId(memberId))
    expect([...inMembers("tim.uy"), ...inAttendance("tim.uy")]).toEqual([])
  })

  it("because they were a guest and are a member now, keeps one row too", async () => {
    const face = { eventId: app.todayEventId, clientId: randomUUID(), member: { first_name: "Totoy", last_name: "Bagong" } }
    const { memberId } = (await reply(await newFace(request("POST", face)))).body
    await soon(() => expect(inAttendance("Totoy")).toHaveLength(1))
    await changePerson(request("PATCH", { action: "makeMember", email: "totoy@example.com" }), withId(memberId))
    await soon(() => expect(inMembers("totoy@example.com")).toHaveLength(1))
    expect(inMembers("Totoy")).toHaveLength(1)
    expect(inAttendance("Totoy Bagong|totoy@example.com")).toHaveLength(1)
  })
})
