// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
const kept = vi.hoisted(() => [] as string[])
vi.mock("@/components/public/offline/worker", () => ({ keepOnPhone: async (path: string) => void kept.push(path), opensWithoutSignal: async () => false }))

import { clearCookies, startApp } from "./app"
import { POST as notNow } from "@/app/install/not-now/route"
import Home from "@/app/page"
import { addDays, manilaDay } from "@/lib/manila"
import { rememberPeople } from "@/lib/people-cookie"

/** When the front page offers to put the app on a phone, against a real database. */
const app = startApp()
const open = async () => {
  const page = await Home()
  await act(async () => void render(page))
}
const card = () => screen.queryByRole("region", { name: "Put CTJ on your phone" })
const hold = (day: string) => app.sql("update events set event_date = $2 where id = $1", [app.todayEventId, day])
const today = manilaDay()

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {})
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36")
})
afterEach(async () => {
  cleanup()
  clearCookies()
  kept.length = 0
  window.localStorage.clear()
  vi.restoreAllMocks()
  await hold(today)
})

it("leaves people alone on the day of an event, and keeps the signal for checking in", async () => {
  await rememberPeople([(await app.sql<{ id: string }>("select id from members limit 1"))[0].id])
  await open()
  expect(screen.getByRole("link", { name: "I'm here" })).toBeInTheDocument()
  expect(card()).toBeNull()
  expect(kept).toEqual([])
})

it("offers it on any other day to whoever checked in on this phone, under everything else, and has the lesson ready", async () => {
  await hold(addDays(today, 5))
  await open()
  expect(card()).toBeNull()
  expect(kept).toEqual(["/study/the-vine"])
  cleanup()

  await rememberPeople([(await app.sql<{ id: string }>("select id from members limit 1"))[0].id])
  await open()
  const verse = screen.getByRole("heading", { name: "Verse for today" })
  expect(verse.compareDocumentPosition(card()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
})

it("doesn't ask again after Not now", async () => {
  await hold(addDays(today, 5))
  await rememberPeople([(await app.sql<{ id: string }>("select id from members limit 1"))[0].id])
  expect((await notNow()).status).toBe(204)
  await open()
  expect(card()).toBeNull()
})
