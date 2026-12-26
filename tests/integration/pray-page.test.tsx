// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", () => {
  const never = () => {
    throw new Error("The Pray page looked at who is asking.")
  }
  return { cookies: never, headers: never }
})
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { startApp } from "./app"
import PrayPage, { metadata } from "@/app/pray/page"

/** What anybody is sent when they open the Pray page. Called the way Next does, against a real database. */

const app = startApp()

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("the Pray page", () => {
  it("comes with what's on the wall and nothing that isn't, and never asks who it's for", async () => {
    const page = await PrayPage()
    // Everything that goes to the phone, the parts nobody would see on the screen too.
    const sent = JSON.stringify(page.props.children.props)
    const rows = await app.sql<{ words: string; place: string; prayer: boolean }>(
      `select words, place from prayers union all
       select u.words, case when p.place = 'wall' then u.place else 'leaders' end from prayer_updates u join prayers p on p.id = u.prayer_id`,
    )
    expect(rows.length).toBeGreaterThan(15)
    for (const { words, place } of rows) expect(sent.includes(JSON.stringify(words).slice(1, -1)), `${place}: ${words}`).toBe(place === "wall")
    expect(sent).not.toMatch(/prayed|audience|reason|hash|last_day/)

    render(page)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Let's pray for each other")
    // From the leaders comes first.
    expect(screen.getAllByRole("article")[0]).toHaveTextContent("From the leadersFor the New Year Fellowship")
  })

  it("stays out of search engines", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })

  it("says so when it can't be loaded, and people can still try to write", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("connection reset")))
    render(await PrayPage())
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the prayers.")
    expect(screen.getByRole("button", { name: "Ask for prayer" })).toBeInTheDocument()
    expect(screen.queryByText(/still empty/)).toBeNull()
  })
})
