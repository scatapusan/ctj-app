// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

import { startApp } from "./app"
import { asQuote } from "@/lib/bible/quote"
import { parseRef, refHref } from "@/lib/bible/refs"
import { readPassages } from "@/lib/bible/text"
import { manilaDay } from "@/lib/manila"
import { verseOfTheDay } from "@/lib/studies/daily-verse"
import Home from "@/app/page"

/** What the front page has to read, under the event and never above it. Against a real database. */

/** The lesson comes in after the rest of the page, so the page is given a moment. */
const openHome = async () => {
  const page = await Home()
  await act(async () => void render(page))
}
const lesson = () => screen.queryByRole("heading", { name: "This week's lesson" })?.closest("section") ?? null
const comesAfter = (later: Element, earlier: Element) =>
  Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)

beforeEach(() => {
  // Supabase takes the pretend browser for a real one with too many copies of itself.
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function hasTodaysVerse() {
  const reference = verseOfTheDay(manilaDay())
  const words = asQuote((await readPassages(reference))!.flatMap(({ parts }) => parts))
  const section = screen.getByRole("heading", { name: "Verse for today" }).closest("section")!
  expect(section).toHaveTextContent(words)
  expect(within(section).getByRole("link", { name: reference })).toHaveAttribute("href", refHref(parseRef(reference)!))
  expect(within(section).getByRole("button", { name: "Make a picture" })).toBeInTheDocument()
  return section
}

describe("on the front page", () => {
  const app = startApp()
  const featured = (slug: string, published = true) =>
    app.sql("update studies set featured_at = now(), is_published = $2 where slug = $1", [slug, published])

  it("are this week's lesson and a verse for today, under what you came to do", async () => {
    await openHome()
    const here = screen.getByRole("link", { name: "I'm here" })
    expect(within(lesson()!).getByRole("link", { name: /The vine\s*John 15:1-11/ })).toHaveAttribute("href", "/study/the-vine")
    expect(comesAfter(lesson()!, here)).toBe(true)
    const verse = await hasTodaysVerse()
    expect(comesAfter(verse, here)).toBe(true)
    // And a way in for whoever never looks at the tabs.
    const pray = screen.getByRole("link", { name: /^Can we pray for you\?/ })
    expect(pray).toHaveAttribute("href", "/pray")
    expect(comesAfter(pray, verse)).toBe(true)
  })

  it("is the lesson the leaders chose last, and never one that isn't shown yet", async () => {
    const [{ slug, title }] = await app.sql<{ slug: string; title: string }>(
      "select slug, title from studies where is_published and slug <> 'the-vine' order by slug limit 1",
    )
    await featured(slug)
    await openHome()
    expect(lesson()).toHaveTextContent(title)
    cleanup()

    await featured(slug, false)
    await openHome()
    expect(lesson()).toHaveTextContent("The vine")
  })

  it("is only the verse when the lessons can't be loaded, and the way in still works", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {})
    const real = globalThis.fetch
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
      /\/rest\/v1\/studies/.test(String(input)) ? Promise.reject(new TypeError("connection reset")) : real(input, init),
    )
    await openHome()
    expect(lesson()).toBeNull()
    expect(screen.getByRole("link", { name: "I'm here" })).toBeInTheDocument()
    await hasTodaysVerse()
  })
})

describe("on the front page, before the update for lessons has run", () => {
  startApp({ skip: ["20261226"] })

  it("is a verse for today, and nothing about lessons", async () => {
    await openHome()
    expect(lesson()).toBeNull()
    expect(screen.getByRole("link", { name: "I'm here" })).toBeInTheDocument()
    await hasTodaysVerse()
  })
})
