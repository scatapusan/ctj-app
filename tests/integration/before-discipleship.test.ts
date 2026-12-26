import { readdirSync } from "node:fs"
import { join } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { getPublicEvents } from "@/lib/public-events"
import { __resetRateLimit } from "@/lib/rate-limit"
import { getLessons } from "@/lib/studies/public"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as disconnect, GET as disciples, POST as connect } from "@/app/api/admin/disciples/route"
import { PATCH as changeEvent } from "@/app/api/admin/events/[id]/route"
import { POST as createEvent } from "@/app/api/admin/events/route"
import { PATCH as changeLifeline } from "@/app/api/admin/lifelines/[id]/route"
import { POST as startLifeline } from "@/app/api/admin/lifelines/route"
import { DELETE as removeMeeting } from "@/app/api/admin/meetups/[id]/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"
import { DELETE as undoMine, POST as weMetMine } from "@/app/api/attend/met/route"
import { POST as openProfile } from "@/app/api/attend/profile/route"

/**
 * The app can be live before somebody has pasted the discipleship and Bible
 * study update into Supabase, or the two before it. Everything it could do
 * already still works, and nothing new breaks, or says it saved what it couldn't.
 */
type Handler = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>

/** Every route behind the console, found by looking, so one that's added later is asked too. */
const ADMIN = join(process.cwd(), "app", "api", "admin")
const routes = readdirSync(ADMIN, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"))
const today = manilaDay()

describe.each([
  { missing: "the newest update", skip: ["20261226"] },
  { missing: "all three updates", skip: ["20261225", "20261226"] },
])("without $missing", ({ skip }) => {
  const app = startApp({ skip })
  const id = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id

  beforeEach(async () => {
    clearCookies()
    __resetRateLimit()
    await login(request("POST", { email: "admin@example.com", pin: "2468" }))
  })

  it("answers every page of the console", async () => {
    const memberId = await id("kyla.evangelista@example.com")
    const [{ id: attendance }] = await app.sql<{ id: string }>("select id from attendance limit 1")
    const url = `/?eventId=${app.todayEventId}&memberId=${memberId}&about=welcome`
    let asked = 0
    for (const file of routes) {
      const { GET } = (await import(join(ADMIN, file))) as { GET?: Handler }
      if (!GET) continue
      const which = { events: app.todayEventId, members: memberId, attendance }[file.split("/")[0]] ?? newId()
      expect((await GET(request("GET", undefined, { url }), withId(which))).status, file).toBeLessThan(500)
      asked++
    }
    expect(asked).toBeGreaterThan(14)
  })

  it("says that disciples and Lifelines aren't switched on, and saves nothing", async () => {
    const { status, body } = await reply(await disciples())
    expect(status).toBe(200)
    expect(body).toMatchObject({ enabled: false, links: [], lifelines: [], studies: [], thisWeekId: null })
    expect(body.people.length).toBeGreaterThan(30)

    const [paolo, kyla] = [await id("core@example.com"), await id("kyla.evangelista@example.com")]
    const link = { disciplerId: paolo, discipleId: kyla, kind: "disciple" }
    const meeting = { id: newId(), day: today, people: [kyla], lifelineId: null }
    for (const answer of [
      await connect(request("POST", link)),
      await disconnect(request("DELETE", link)),
      await startLifeline(request("POST", { id: newId(), name: "Nangka Lifeline", people: [] })),
      await changeLifeline(request("PATCH", { name: "Nangka Lifeline" }), withId(newId())),
      await weMet(request("POST", meeting)),
      await weMet(request("POST", { ...meeting, lifelineId: newId() })),
      await removeMeeting(request("DELETE"), withId(newId())),
    ]) {
      expect(await reply(answer)).toEqual({ status: 409, body: { error: "This needs the database update first. Ask an admin." } })
    }
  })

  it("opens a person's page without that part", async () => {
    const { status, body } = await reply(await person(request("GET"), withId(await id("kyla.evangelista@example.com"))))
    expect(status).toBe(200)
    expect(body.discipling).toBeNull()
  })

  it("opens My page without a circle, and doesn't call that a failure", async () => {
    const mine = { memberId: await id("joshua.magno@example.com"), pin: "4321" }
    const { status, body } = await reply(await openProfile(request("POST", mine)))
    expect(status).toBe(200)
    expect(body).toMatchObject({ member: { first_name: "Joshua" }, circle: null })
    expect(body).not.toHaveProperty("circleFailed")
    const meeting = { ...mine, id: newId(), day: today, people: [mine.memberId] }
    expect((await weMetMine(request("POST", meeting))).status).toBe(409)
    expect((await undoMine(request("DELETE", meeting))).status).toBe(409)
  })

  it("saves an event without what it's about, and says so when that's all there was to save", async () => {
    const wanted = { name: "March Fellowship", event_date: today, study_id: newId(), passage: "John 15:1-8" }
    const { status, body } = await reply(await createEvent(request("POST", wanted)))
    expect(status).toBe(200)
    expect(body.event).toMatchObject({ name: "March Fellowship", studyId: null, passage: null })
    const change = async (fields: object) => (await changeEvent(request("PATCH", fields), withId(body.event.id))).status
    expect(await change({ name: "April Fellowship", passage: "Psalm 100" })).toBe(200)
    expect(await change({ passage: "Psalm 100" })).toBe(409)
    expect(await app.sql("select name from events where id = $1", [body.event.id])).toEqual([{ name: "April Fellowship" }])
  })

  it("has nothing to say about lessons on the public pages, and no trouble either", async () => {
    expect(await getLessons()).toEqual({ lessons: [], thisWeek: null })
    const events = await getPublicEvents()
    expect(events!.find((event) => event.id === app.todayEventId)).toMatchObject({ name: "Christmas Fellowship", study: null })
  })
})
