import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { StudiesResponse, Study } from "@/lib/api-types"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import { __resetRateLimit } from "@/lib/rate-limit"
import type { LessonUse } from "@/lib/studies/library"
import { findLesson, getLessons } from "@/lib/studies/public"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as weMet } from "@/app/api/admin/meetups/route"
import { DELETE as remove, GET as read, PATCH as change } from "@/app/api/admin/studies/[id]/route"
import { GET as passage } from "@/app/api/admin/studies/passage/route"
import { GET as list, POST as add } from "@/app/api/admin/studies/route"

const app = startApp()
const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const library = async () => (await reply(await list())).body as StudiesResponse
const inLibrary = async (title: string) => (await library()).studies.filter((one) => one.title === title)
const patch = async (id: string, body: object) => reply(await change(request("PATCH", body), withId(id)))
const post = async (body: object) => reply(await add(request("POST", body)))
const open = async (id: string) => (await reply(await read(request("GET"), withId(id)))).body as { study: Study; thisWeek: boolean; usedBy: LessonUse }
const onStudyPage = async () => (await getLessons())!.lessons.map((one) => one.slug)

const mine = (more: object = {}) => ({ id: newId(), title: "Hope that holds", passage: "rom 5:1-5", questions: [" What is hope? ", ""], published: true, ...more })

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await asCore()
})

describe("our library", () => {
  it("is for leaders only", async () => {
    const [{ id }] = await inLibrary("The vine")
    clearCookies()
    for (const answer of [
      await list(),
      await add(request("POST", mine())),
      await read(request("GET"), withId(id)),
      await change(request("PATCH", { published: false }), withId(id)),
      await remove(request("DELETE"), withId(id)),
      await passage(request("GET", undefined, { url: "/?ref=John+3:16" })),
    ]) {
      expect(answer.status).toBe(403)
    }
  })

  it("takes a ready-made lesson once, however often it's added", async () => {
    const first = await post({ starter: "follow-me", published: true })
    const second = await post({ starter: "follow-me", published: false })
    expect(first.body).toMatchObject({ ok: true, slug: "follow-me" })
    expect(second.body).toEqual(first.body)
    const { study } = await open(first.body.id)
    // A second try doesn't change what the first one did.
    expect(study).toMatchObject({ starter: "follow-me", series: "Follow me", position: 1, passage: "Mark 1:14-20", published: true })
    expect(study.questions).toHaveLength(6)
    expect(await onStudyPage()).toContain("follow-me")
    expect((await post({ starter: "never-was", published: true })).status).toBe(404)
  })

  it("saves one of their own the way the app writes things, and only once", async () => {
    const lesson = mine()
    expect((await post(lesson)).body).toEqual({ ok: true, id: lesson.id, slug: "hope-that-holds" })
    // The reply got lost, so they pressed Save again, with one more thing typed.
    expect((await post({ ...lesson, bigIdea: "God doesn't let go." })).body).toEqual({ ok: true, id: lesson.id, slug: "hope-that-holds" })
    expect(await inLibrary("Hope that holds")).toHaveLength(1)
    expect((await open(lesson.id)).study).toMatchObject({ passage: "Romans 5:1-5", questions: ["What is hope?"], bigIdea: "God doesn't let go.", series: null, position: null })
  })

  it("doesn't let an old form undo what somebody changed since", async () => {
    const lesson = mine({ title: "Old form" })
    await post(lesson)
    await patch(lesson.id, { prayer: "Amen." })
    const { status, body } = await post(lesson)
    expect(status).toBe(409)
    expect(body.error).toMatch(/open it from Lessons/)
    expect((await open(lesson.id)).study.prayer).toBe("Amen.")
  })

  it("gives two lessons with one title an address each, and none of them the reading plans'", async () => {
    const slugs = []
    for (const title of ["Twice", "Twice", "TWICE!", "Plans"]) slugs.push((await post(mine({ title }))).body.slug)
    expect(slugs).toEqual(["twice", "twice-2", "twice-3", "plans-2"])
  })

  it("says what's wrong, in words", async () => {
    const said = async (more: object) => (await post(mine(more))).body.error
    expect(await said({ title: " " })).toBe("Give the lesson a title.")
    expect(await said({ passage: "" })).toBe("Add the Bible passage.")
    expect(await said({ passage: "John 3:99" })).toMatch(/couldn't find that passage/)
    expect(await said({ passage: "Genesis 1-20" })).toMatch(/a lot to read/)
    expect(await said({ memoryVerse: "John 3:16; 3:18" })).toMatch(/memory verse/)
    expect(await said({ series: "Ours", position: 1.5 })).toMatch(/place in the series/)
    expect((await post({ ...mine(), id: "x" })).status).toBe(400)
  })
})

describe("changing a lesson", () => {
  it("keeps its address, and what wasn't sent", async () => {
    const lesson = mine({ title: "First name", series: "Ours", position: 3 })
    const { body } = await post(lesson)
    expect((await patch(lesson.id, { title: "Second name" })).status).toBe(200)
    expect((await open(lesson.id)).study).toMatchObject({ title: "Second name", slug: body.slug, series: "Ours", position: 3, passage: "Romans 5:1-5" })
    // Without a series it has no place in one.
    await patch(lesson.id, { series: "" })
    expect((await open(lesson.id)).study).toMatchObject({ series: null, position: null })
  })

  it("tells the second of two leaders, and keeps what the first one saved", async () => {
    const lesson = mine({ title: "Two at once" })
    await post(lesson)
    const { updatedAt } = (await open(lesson.id)).study
    expect((await patch(lesson.id, { prayer: "Hers", updatedAt })).status).toBe(200)
    const late = await patch(lesson.id, { prayer: "His", updatedAt })
    expect(late.status).toBe(409)
    expect(late.body).toMatchObject({ code: "CHANGED", study: { prayer: "Hers" } })
    // He has seen it now, and saves his over it.
    expect((await patch(lesson.id, { prayer: "His", updatedAt: late.body.study.updatedAt })).status).toBe(200)
    expect((await open(lesson.id)).study.prayer).toBe("His")
  })

  it("doesn't count showing it, or choosing it for the week, as a change to the words", async () => {
    const lesson = mine({ title: "Only shown", published: false })
    await post(lesson)
    const { updatedAt } = (await open(lesson.id)).study
    await patch(lesson.id, { published: true })
    await patch(lesson.id, { thisWeek: true })
    expect((await patch(lesson.id, { prayer: "Amen.", updatedAt })).status).toBe(200)
  })

  it("says so when it's gone", async () => {
    expect((await patch(newId(), { title: "x" })).status).toBe(404)
    expect((await patch("nope", { title: "x" })).status).toBe(404)
    expect((await reply(await read(request("GET"), withId(newId())))).status).toBe(404)
  })
})

describe("this week's lesson", () => {
  const thisWeek = async () => (await getLessons())!.thisWeek?.slug ?? null

  it("is one at a time, and never a draft", async () => {
    const [{ id: vine }] = await inLibrary("The vine")
    const [{ id: shepherd }] = await inLibrary("The good shepherd")
    const [{ id: draft }] = await inLibrary("At home")
    await patch(vine, { thisWeek: true })
    expect(await thisWeek()).toBe("the-vine")
    await patch(shepherd, { thisWeek: true })
    expect(await thisWeek()).toBe("the-good-shepherd")
    expect((await library()).thisWeekId).toBe(shepherd)

    const refused = await patch(draft, { thisWeek: true })
    expect(refused.status).toBe(409)
    expect(refused.body.error).toMatch(/draft/)
    expect(await thisWeek()).toBe("the-good-shepherd")

    // Taken down, it's nobody's week. Last week's doesn't come back by itself.
    await patch(shepherd, { published: false })
    expect(await thisWeek()).toBeNull()
    await patch(shepherd, { published: true })
    expect(await thisWeek()).toBeNull()
    await patch(vine, { thisWeek: true })
    expect(await thisWeek()).toBe("the-vine")
    // Undo, when there was none before.
    await patch(vine, { thisWeek: false })
    expect(await thisWeek()).toBeNull()
    await patch(vine, { thisWeek: true })
  })
})

describe("what the public sees", () => {
  it("is what leaders have shown, with the next one in the series", async () => {
    const shown = await onStudyPage()
    expect(shown).toContain("the-vine")
    expect(shown).not.toContain("at-home")
    expect(await findLesson("at-home")).toBeNull()
    expect(await findLesson("never-was")).toBeNull()
    expect(await findLesson("the-good-shepherd")).toMatchObject({ lesson: { position: 3 }, next: { slug: "the-resurrection-and-the-life" } })
    expect((await findLesson("the-vine"))!.next).toBeNull()
  })
})

describe("who uses a lesson", () => {
  it("is the open Lifelines that chose it, and the events from today on", async () => {
    const lesson = mine({ title: "In use" })
    await post(lesson)
    expect((await open(lesson.id)).usedBy).toEqual({ lifelines: [], events: [] })

    await app.sql("insert into lifelines (name, study_id, is_active) values ('Tumana Lifeline', $1, true), ('Closed Lifeline', $1, false), ('Barangka Lifeline', $1, true)", [lesson.id])
    const [today, yesterday, later] = [0, -1, 20].map((days) => addDays(manilaDay(), days))
    await app.sql(
      `insert into events (name, event_date, is_active, study_id)
       values ('Camp', $4, true, $1), ('Tonight', $2, true, $1), ('Last night', $3, true, $1), ('Something else', $4, true, null)`,
      [lesson.id, today, yesterday, later],
    )
    expect((await open(lesson.id)).usedBy).toEqual({
      lifelines: ["Barangka Lifeline", "Tumana Lifeline"],
      events: [
        { name: "Tonight", day: today },
        { name: "Camp", day: later },
      ],
    })
    await app.sql("delete from events where study_id = $1", [lesson.id])
    await app.sql("delete from lifelines where study_id = $1", [lesson.id])
  })
})

describe("deleting a lesson", () => {
  it("leaves the meetings and events that used it, and what was read", async () => {
    const lesson = mine({ title: "Short life" })
    await post(lesson)
    const meetup = newId()
    const [{ id: someone }] = await app.sql<{ id: string }>("select id from members where first_name = 'Gabriel'")
    // The passage comes from the lesson, so the meeting doesn't have it by itself.
    expect((await weMet(request("POST", { id: meetup, day: manilaDay(), people: [someone], studyId: lesson.id }))).status).toBe(200)
    await app.sql("update events set study_id = $1, passage = null where id = $2", [lesson.id, app.todayEventId])

    expect((await remove(request("DELETE"), withId(lesson.id))).status).toBe(200)
    expect(await app.sql("select study_id, passage from meetups where id = $1", [meetup])).toEqual([{ study_id: null, passage: "Romans 5:1-5" }])
    expect(await app.sql("select study_id, passage from events where id = $1", [app.todayEventId])).toEqual([{ study_id: null, passage: "Romans 5:1-5" }])
    expect(await onStudyPage()).not.toContain("short-life")
    expect((await remove(request("DELETE"), withId(lesson.id))).status).toBe(404)
    expect(await app.sql("select action from leader_log order by created_at desc limit 1")).toEqual([{ action: "delete_lesson" }])
  })
})

describe("checking a passage while they type", () => {
  const check = async (ref: string) => reply(await passage(request("GET", undefined, { url: `/?${new URLSearchParams({ ref })}` })))

  it("gives it back the way we write it, with the words", async () => {
    const { status, body } = await check("jn 15:5")
    expect(status).toBe(200)
    expect(body.passage).toBe("John 15:5")
    expect(body.read[0].parts[0].verses[0]).toMatchObject({ n: 5, text: expect.stringMatching(/I am the vine/) })
    expect((await check("Hezekiah 3")).status).toBe(404)
    expect((await check("")).status).toBe(404)
  })
})
