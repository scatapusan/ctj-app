import { beforeEach, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import { manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { getPublicEvent } from "@/lib/public-events"
import { getLessons } from "@/lib/studies/public"
import { PATCH as change } from "@/app/api/admin/events/[id]/route"
import { GET as events, POST as create } from "@/app/api/admin/events/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as library, POST as add } from "@/app/api/admin/studies/route"

/** The new code is live and nobody has run its database update yet. */
startApp({ skip: ["20261226"] })

beforeEach(async () => {
  clearCookies()
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
})

it("still saves an event, and doesn't offer what it couldn't keep", async () => {
  expect((await reply(await events())).body.hasStudy).toBe(false)
  const { status, body } = await reply(await create(request("POST", { id: newId(), name: "Sunday", event_date: manilaDay(), study_id: null, passage: null })))
  expect(status).toBe(200)
  expect((await getPublicEvent(body.event.id))!.study).toBeNull()
  // A form from another version of the app. Saying "saved" would be wrong.
  const late = await reply(await change(request("PATCH", { passage: "Psalm 100" }), withId(body.event.id)))
  expect(late.status).toBe(409)
})

it("has a library that's switched off, and a Study page without lessons rather than an error", async () => {
  expect((await reply(await library())).body).toEqual({ enabled: false, studies: [], thisWeekId: null })
  const added = await reply(await add(request("POST", { starter: "the-vine", published: true })))
  expect(added.status).toBe(409)
  expect(added.body.error).toMatch(/database update/)
  expect(await getLessons()).toEqual({ lessons: [], thisWeek: null })
})
