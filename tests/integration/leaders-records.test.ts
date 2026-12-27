import { randomUUID } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { LogResponse } from "@/lib/api-types"
import { whatHappened } from "@/components/admin/tools/log-words"
import { __resetRateLimit } from "@/lib/rate-limit"
import { DELETE as cancel, PATCH as changeGroup } from "@/app/api/admin/attendance/route"
import { GET as record } from "@/app/api/admin/attendance/[id]/route"
import { GET as exportList } from "@/app/api/admin/attendance/export/route"
import { DELETE as deletePhotos } from "@/app/api/admin/attendance/photos/route"
import { POST as logFollowUp } from "@/app/api/admin/follow-ups/route"
import { GET as home } from "@/app/api/admin/home/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as readLog } from "@/app/api/admin/log/route"
import { GET as me } from "@/app/api/admin/me/route"

const app = startApp()
const eventId = async (name: string) => (await app.sql<{ id: string }>("select id from events where name = $1", [name]))[0].id
const lastInLog = async () => ((await reply(await readLog())).body as LogResponse).entries[0]

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
})

describe("deleting a retreat's baby photos", () => {
  it("is in the leaders' log, in words, and only when something was deleted", async () => {
    const retreat = await eventId("Youth & YA Retreat")
    const remove = async () => (await reply(await deletePhotos(request("DELETE", undefined, { url: `/?eventId=${retreat}` })))).body.deleted
    expect(await remove()).toBeGreaterThan(1)
    const entry = await lastInLog()
    expect(entry).toMatchObject({ action: "delete_photos", event: "Youth & YA Retreat" })
    expect(whatHappened(entry)).toBe("Andrea Villanueva deleted the baby photos from Youth & YA Retreat")
    expect(await remove()).toBe(0)
    expect((await lastInLog()).id).toBe(entry.id)
  })
})

describe("taking someone off a list", () => {
  it("is done when they're off it already, and says so nowhere as a failure", async () => {
    const [row] = await app.sql<{ id: string }>("select id from attendance where event_id = $1 and status = 'registered' limit 1", [
      await eventId("Youth & YA Retreat"),
    ])
    const takeOff = async () => reply(await cancel(request("DELETE", undefined, { url: `/?id=${row.id}` })))
    expect(await takeOff()).toEqual({ status: 200, body: { ok: true } })
    // The reply got lost, so they press it again.
    expect(await takeOff()).toEqual({ status: 200, body: { ok: true } })

    // Another leader still has the record open.
    const change = await reply(await changeGroup(request("PATCH", { id: row.id, category: "ya" })))
    expect(change).toEqual({ status: 404, body: { error: "They're already off this list." } })
    expect((await reply(await record(request("GET"), withId(row.id)))).body.error).toBe("This person is no longer on the list.")
  })
})

describe("the downloaded list", () => {
  /** Status, when they signed up and when they arrived, by name. */
  async function timesIn(event: string) {
    const csv = await (await exportList(request("GET", undefined, { url: `/?eventId=${await eventId(event)}` }))).text()
    const [head, ...lines] = csv.replace(/^\uFEFF/, "").split("\r\n").map((line) => line.slice(1, -1).split('","'))
    const at = (title: string) => head.indexOf(title)
    return lines.map((line) => [line[at("Status")], line[at("Signed Up At")], line[at("Arrived At")]])
  }

  it("doesn't say that people who walked in had signed up", async () => {
    const rows = await timesIn("Worship Night")
    expect(rows.length).toBeGreaterThan(10)
    for (const [status, signedUp, arrived] of rows) {
      expect([status, signedUp]).toEqual(["Came", ""])
      expect(arrived).toMatch(/^\d{4}-\d\d-\d\d 1[5-6]:/)
    }
  })

  it("has both times for a retreat", async () => {
    const rows = await timesIn("Youth & YA Retreat")
    const came = rows.filter(([status]) => status === "Came")
    expect(came.length).toBeGreaterThan(10)
    for (const [, signedUp, arrived] of came) expect(signedUp < arrived).toBe(true)
    expect(rows.filter(([status]) => status === "Signed up").every(([, signedUp, arrived]) => signedUp && !arrived)).toBe(true)
  })
})

describe("when the database doesn't answer", () => {
  it("doesn't make it sound as if this leader lost their access", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:1")
    vi.spyOn(console, "error").mockImplementation(() => {})
    const loading = await reply(await home())
    const saving = await reply(await logFollowUp(request("POST", { memberId: randomUUID(), action: "claimed" })))
    const asking = await reply(await me(request("GET")))
    vi.restoreAllMocks()
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", url!)
    for (const { status, body } of [loading, saving, asking]) {
      expect(status).toBe(503)
      expect(body.error).toBe("The app isn't working right now. Please try again in a minute.")
    }
  })
})
