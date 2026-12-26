// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar, headers: async () => new Headers({ host: "ctj.example", "x-forwarded-proto": "https" }) }
})
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  notFound: () => {
    throw new Error("404")
  },
}))

import { startApp } from "./app"
import AttendPage from "@/app/attend/page"
import LeadPage from "@/app/study/[slug]/lead/page"
import LessonNotFound from "@/app/study/[slug]/not-found"
import LessonPage, { generateMetadata } from "@/app/study/[slug]/page"
import StudyPage from "@/app/study/page"

/** What anybody sees of the lessons. Called the way Next does, against a real database. */

const app = startApp()
const at = (slug: string) => ({ params: Promise.resolve({ slug }) })
const headings = () => screen.getAllByRole("heading").map((one) => one.textContent)
const links = () => screen.getAllByRole("link", { hidden: true }).map((one) => one.getAttribute("href"))

/** The database stops answering. */
function lose(path: RegExp) {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const real = globalThis.fetch
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    path.test(String(input)) ? Promise.reject(new TypeError("connection reset")) : real(input, init),
  )
}

beforeEach(() => {
  // Supabase takes the pretend browser for a real one with too many copies of itself.
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("the Study page", () => {
  it("has this week's lesson first, then the series, and no drafts", async () => {
    render(await StudyPage())
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The vine")
    expect(screen.getByRole("link", { name: "Open the lesson" })).toHaveAttribute("href", "/study/the-vine")
    expect(headings()).toEqual(["The vine", "Lessons", "First steps", "Real life", "I am", "Reading plans"])
    expect(links()).toContain("/study/better-together")
    // "At home" is still a draft.
    expect(links()).not.toContain("/study/at-home")
    expect(document.body).not.toHaveTextContent("At home")
  })

  it("still has the plans and the Bible when the lessons can't be loaded, and says so", async () => {
    lose(/\/studies/)
    render(await StudyPage())
    expect(screen.getByRole("alert")).toHaveTextContent("We couldn't load the lessons.")
    expect(screen.queryByText(/will show up here/)).toBeNull()
    expect(headings()).toEqual(["Study", "Reading plans"])
    expect(links()).toContain("/bible")
  })
})

describe("a lesson's page", () => {
  it("has everything in the order a group goes through it, and the next one", async () => {
    render(await LessonPage(at("the-bread-of-life")))
    expect(headings()).toEqual([
      "The bread of life", "Start", "Read John 6:26-40", "Talk about it", "Live it", "Pray", "Memory verse",
      // Under the leader's notes, which are folded.
      "If someone tells you something serious",
      "Next in I am",
    ])
    expect(screen.getByRole("figure")).toHaveTextContent(/I am the bread of life.*John 6:35/)
    expect(within(screen.getByRole("navigation", { name: "More lessons" })).getByRole("link", { name: /The light of the world/ })).toHaveAttribute(
      "href",
      "/study/the-light-of-the-world",
    )
    // On paper, where to find it.
    expect(document.body).toHaveTextContent("This lesson on your phone: https://ctj.example/study/the-bread-of-life")
  })

  it("isn't there for a draft, or one that never was, and says where to go", async () => {
    await expect(LessonPage(at("at-home"))).rejects.toThrow("404")
    await expect(LeadPage(at("no-such-lesson"))).rejects.toThrow("404")
    expect(await generateMetadata(at("at-home"))).toEqual({ title: "Study" })
    render(<LessonNotFound />)
    expect(screen.getByRole("link", { name: "See what we're studying" })).toHaveAttribute("href", "/study")
  })

  it("doesn't call a lesson gone when it couldn't look", async () => {
    lose(/\/studies/)
    render(await LessonPage(at("the-vine")))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("We couldn't load this lesson.")
    expect(screen.getByText("Try again")).toHaveAttribute("href", "")
  })

  it("shows its own picture in the group chat", async () => {
    expect(await generateMetadata(at("the-vine"))).toMatchObject({
      title: "The vine",
      description: "John 15:1-11. Stay close to Jesus, and good things will grow.",
      openGraph: { images: [{ url: "/og?study=the-vine" }] },
    })
  })
})

describe("the event at the door", () => {
  it("knows what we're reading without asking again, and still opens when the lessons don't", async () => {
    const [{ id }] = await app.sql<{ id: string }>("select id from events where event_date = (now() at time zone 'Asia/Manila')::date limit 1")
    const attend = () => AttendPage({ searchParams: Promise.resolve({ event: id }) })
    lose(/\/studies/)
    render(await attend())
    expect(screen.getByText("Christmas Fellowship")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Who's checking in?" })).toBeInTheDocument()
  })
})
