import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { ConsoleEvent, StudiesResponse } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { getPublicEvent } from "@/lib/public-events"
import { __resetRateLimit } from "@/lib/rate-limit"
import { PATCH as change } from "@/app/api/admin/events/[id]/route"
import { GET as events, POST as create } from "@/app/api/admin/events/route"
import { POST as login } from "@/app/api/admin/login/route"
import { DELETE as removeLesson, PATCH as changeLesson } from "@/app/api/admin/studies/[id]/route"
import { GET as library } from "@/app/api/admin/studies/route"

const app = startApp()
const lessonCalled = async (title: string) => ((await reply(await library())).body as StudiesResponse).studies.find((one) => one.title === title)!
const patch = async (id: string, body: object) => reply(await change(request("PATCH", body), withId(id)))
const post = async (body: object) => reply(await create(request("POST", { id: newId(), name: "February Fellowship", event_date: addDays(manilaDay(), 30), ...body })))
const publicStudy = async (id: string) => (await getPublicEvent(id))!.study

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
})

describe("what we're studying at an event", () => {
  it("can be a lesson, which people can open", async () => {
    const lesson = await lessonCalled("Better together")
    const made = await post({ study_id: lesson.id, passage: lesson.passage })
    expect(made.body.event).toMatchObject({ studyId: lesson.id, passage: "Acts 2:41-47" })
    expect(await publicStudy(made.body.event.id)).toEqual({ slug: "better-together", passage: "Acts 2:41-47", href: "/study/better-together" })
  })

  it("can be only a passage, written our way however it's typed, and opens the chapter", async () => {
    const { event } = (await post({ passage: " ps 100 " })).body as { event: ConsoleEvent }
    expect(event).toMatchObject({ studyId: null, passage: "Psalm 100" })
    expect(await publicStudy(event.id)).toEqual({ slug: null, passage: "Psalm 100", href: "/bible/psalms/100?v=all" })
    // Several from here and there are listed first, so that each can be opened.
    await patch(event.id, { passage: "John 3:16; Romans 5:8" })
    expect(await publicStudy(event.id)).toMatchObject({ href: "/bible?q=John+3%3A16%3B+Romans+5%3A8" })
    await patch(event.id, { passage: "jn 15:1-11" })
    expect(await publicStudy(event.id)).toEqual({ slug: null, passage: "John 15:1-11", href: "/bible/john/15?v=1-11" })
  })

  it("can be taken off again", async () => {
    const lesson = await lessonCalled("Better together")
    const { event } = (await post({ study_id: lesson.id, passage: lesson.passage })).body
    expect((await patch(event.id, { study_id: null, passage: null })).status).toBe(200)
    expect(await publicStudy(event.id)).toBeNull()
  })

  it("shows only the passage of a draft", async () => {
    const draft = await lessonCalled("At home")
    expect(draft.published).toBe(false)
    const { event } = (await post({ study_id: draft.id, passage: draft.passage })).body
    expect(await publicStudy(event.id)).toMatchObject({ slug: null, passage: "Ephesians 6:1-4", href: "/bible/ephesians/6?v=1-4" })
    await changeLesson(request("PATCH", { published: true }), withId(draft.id))
    expect(await publicStudy(event.id)).toMatchObject({ slug: "at-home" })
  })

  it("says so when somebody deleted the lesson while the form was open", async () => {
    const lesson = await lessonCalled("The friends you keep")
    const { event } = (await post({ study_id: lesson.id, passage: lesson.passage })).body
    await removeLesson(request("DELETE"), withId(lesson.id))
    // An event that used it keeps the passage.
    expect(await publicStudy(event.id)).toMatchObject({ slug: null, passage: "Proverbs 13:20; 17:17; 27:6; 27:17" })

    for (const late of [await post({ study_id: lesson.id }), await patch(event.id, { study_id: lesson.id })]) {
      expect(late.status).toBe(409)
      expect(late.body.error).toBe("That lesson was deleted. Pick another one.")
    }
  })

  it("doesn't take a passage that isn't in the Bible", async () => {
    for (const passage of ["John 3:99", "Hezekiah 3", "the bit about the sheep"]) {
      const { status, body } = await post({ passage })
      expect(status, passage).toBe(400)
      expect(body.error).toMatch(/couldn't find that passage/)
    }
    expect((await post({ passage: "Genesis 1-20" })).body.error).toMatch(/a lot to read/)
  })

  it("is on offer, because the update has run", async () => {
    expect((await reply(await events())).body.hasStudy).toBe(true)
    expect(await app.sql("select 1 from events where passage = 'ps 100'")).toEqual([])
  })
})
