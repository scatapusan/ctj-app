// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { AddReady } from "@/components/admin/studies/add-ready"
import { LessonPage } from "@/components/admin/studies/lesson-page"
import { LessonLibrary } from "@/components/admin/studies/library"
import type { Study } from "@/lib/api-types"
import { addDays, manilaDay, shortDay } from "@/lib/manila"
import { SERIES_ABOUT, starterBriefs } from "@/lib/studies/starters"
import { router } from "../helpers/navigation"
import { aLibrary, asLeader, lesson, server } from "../helpers/lessons"

const vine = lesson()
const way = lesson({ id: "33333333-3333-4333-8333-333333333333", slug: "the-way", title: "The way", passage: "John 14:1-9", position: 5, starter: "the-way" })
const draft = lesson({ id: "44444444-4444-4444-8444-444444444444", slug: "salt", title: "Salt", passage: "Matthew 5:13-16", series: null, position: null, starter: null, published: false })

const library = () => asLeader(<LessonLibrary starters={starterBriefs()} about={SERIES_ABOUT} />)
const page = (of: Study) => asLeader(<LessonPage id={of.id} origin="https://ctj.example" seriesNames={Object.keys(SERIES_ABOUT)} />)
const region = (name: string) => within(screen.getByRole("region", { name }))
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }))

beforeEach(() => {
  window.history.replaceState(null, "", "/admin/studies")
  window.localStorage.clear()
  vi.clearAllMocks()
  aLibrary({ ...way }, { ...vine }, { ...draft })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe("our library", () => {
  it("offers the next lesson in the series for the week, and takes it back", async () => {
    server.thisWeekId = way.id
    library()
    await screen.findByRole("heading", { name: "This week's lesson" })
    expect(region("This week's lesson").getByRole("link")).toHaveTextContent("The way")
    expect(region("This week's lesson").getByText("Next in I am")).toBeInTheDocument()
    await press("Use this one now")
    expect(region("This week's lesson").getByRole("link")).toHaveTextContent("The vine")
    await waitFor(() => expect(server.thisWeekId).toBe(vine.id))

    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(region("This week's lesson").getByRole("link")).toHaveTextContent("The way")
    await waitFor(() => expect(server.thisWeekId).toBe(way.id))
  })

  it("doesn't offer the one after it right away, so tapping again skips nothing", async () => {
    server.studies = [lesson({ ...way, id: "55555555-5555-4555-8555-555555555555", slug: "the-resurrection", title: "The resurrection", position: 4 }), { ...way }, { ...vine }]
    server.thisWeekId = server.studies[0].id
    library()
    const week = await screen.findByRole("region", { name: "This week's lesson" })
    await press("Use this one now")
    expect(within(week).getByRole("link")).toHaveTextContent("The way")
    expect(within(week).queryByRole("button", { name: "Use this one now" })).toBeNull()
    expect(within(week).getByText(/It's on top of the Study page now/)).toBeInTheDocument()
    // The button went, and the cursor stays close by.
    expect(screen.getByRole("heading", { name: "This week's lesson" })).toHaveFocus()

    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(within(week).getByRole("link")).toHaveTextContent("The resurrection")
    expect(within(week).getByRole("button", { name: "Use this one now" })).toBeInTheDocument()
  })

  it("says Choose another for the week, at the end of a series too. On its own page, editing means the words", async () => {
    server.thisWeekId = vine.id
    library()
    const week = await screen.findByRole("region", { name: "This week's lesson" })
    expect(within(week).queryByRole("button", { name: "Use this one now" })).toBeNull()
    await userEvent.click(within(week).getByRole("button", { name: "Choose another" }))
    expect(await screen.findByRole("dialog", { name: "Choose this week's lesson" })).toBeInTheDocument()
    cleanup()

    page(vine)
    await userEvent.click(await screen.findByRole("button", { name: "Edit the lesson" }))
    expect(await screen.findByRole("dialog", { name: "Edit the lesson" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^Change/, hidden: true })).toBeNull()
  })

  it("puts the old one back when the change didn't arrive", async () => {
    server.thisWeekId = way.id
    server.instead = ({ method }) => (method === "PATCH" ? "no signal" : null)
    library()
    await screen.findByRole("heading", { name: "This week's lesson" })
    await press("Use this one now")
    expect(await screen.findByText("This week's lesson didn't change")).toBeInTheDocument()
    expect(region("This week's lesson").getByRole("link")).toHaveTextContent("The way")
  })

  it("never offers a draft for the week", async () => {
    library()
    await userEvent.click(await screen.findByRole("button", { name: "Choose one" }))
    const sheet = within(await screen.findByRole("dialog"))
    expect(sheet.getByRole("button", { name: /The vine/ })).toBeInTheDocument()
    expect(sheet.queryByRole("button", { name: /Salt/ })).toBeNull()
    await userEvent.type(sheet.getByLabelText("Search lessons"), "john 14")
    expect(sheet.queryByRole("button", { name: /The vine/ })).toBeNull()
    await userEvent.click(sheet.getByRole("button", { name: /The way/ }))
    await waitFor(() => expect(server.thisWeekId).toBe(way.id))
  })

  it("marks drafts, and lists only the ready-made ones that aren't ours yet", async () => {
    library()
    expect(await screen.findByText("1 draft")).toBeInTheDocument()
    const links = screen.getAllByRole("link", { hidden: true }).map((link) => link.getAttribute("href"))
    expect(links).toContain(`/admin/studies/${vine.id}`)
    expect(links).toContain("/admin/studies/ready/the-bread-of-life")
    expect(links).not.toContain("/admin/studies/ready/the-vine")
    expect(region("Ready-made lessons").getByText(/drafted with AI/)).toBeInTheDocument()
  })

  it("can be read before the database update has run, and says what it's waiting for", async () => {
    server.enabled = false
    server.studies = []
    library()
    expect(await screen.findByText(/An admin has to run the discipleship and Bible study update/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Write a lesson" })).toBeNull()
    expect(screen.getByRole("heading", { name: "Ready-made lessons" })).toBeInTheDocument()
  })

  it("doesn't look empty when it couldn't be loaded", async () => {
    server.instead = ({ url }) => (url === "/api/admin/studies" ? { status: 500, json: { error: "Couldn't load the lessons. Please try again." } } : null)
    library()
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the lessons")
    expect(screen.queryByText("No lessons of our own yet")).toBeNull()
  })
})

describe("a ready-made lesson", () => {
  const series = starterBriefs().filter((one) => one.series === "Follow me")
  const read = (slug: string) => asLeader(<AddReady lesson={series.find((one) => one.slug === slug)!} series={series} />)

  it("is added once it's been read, and then there's the next one", async () => {
    read("follow-me")
    await userEvent.click(await screen.findByRole("button", { name: "Add to our library" }))
    expect(await screen.findByText("It's in our library")).toBeInTheDocument()
    expect(server.sent).toEqual([{ method: "POST", url: "/api/admin/studies", body: { starter: "follow-me", published: true } }])
    expect(screen.getByRole("link", { name: /Every day/ })).toHaveAttribute("href", "/admin/studies/ready/every-day")
  })

  it("can be changed first, as a draft", async () => {
    read("follow-me")
    await userEvent.click(await screen.findByRole("button", { name: "Change it first" }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/admin/studies/22222222-2222-4222-8222-222222222222?edit=1"))
    expect(server.sent[0].body).toEqual({ starter: "follow-me", published: false })
  })

  it("isn't offered twice", async () => {
    server.studies = [lesson({ id: "55555555-5555-4555-8555-555555555555", starter: "follow-me" })]
    read("follow-me")
    expect(await screen.findByText("It's in our library")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add to our library" })).toBeNull()
  })
})

describe("one of our lessons", () => {
  it("can't be for the week while it's a draft", async () => {
    page(draft)
    expect(await screen.findByRole("button", { name: "Show it on the Study page" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Make it this week's lesson" })).toBeNull()
    expect(screen.queryByRole("heading", { name: "Tell people" })).toBeNull()
    expect(screen.queryByRole("link", { name: /the way people do/ })).toBeNull()
    await press("Show it on the Study page")
    expect(await screen.findByRole("button", { name: "Make it this week's lesson" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "See it the way people do, or print it" })).toHaveAttribute("href", "/study/salt")
    expect(region("Tell people").getByText("https://ctj.example/study/salt")).toBeInTheDocument()
    expect(region("Tell people").getByText(/^Let's read "Salt", Matthew 5:13-16 together\. .*https:\/\/ctj\.example\/study\/salt$/)).toBeInTheDocument()
  })

  it("asks before this week's is hidden", async () => {
    server.thisWeekId = vine.id
    page(vine)
    await userEvent.click(await screen.findByRole("button", { name: "Hide this lesson" }))
    expect(await screen.findByRole("alertdialog", { name: 'Hide "The vine"?' })).toHaveTextContent("It's this week's lesson. There's none until you choose another.")
    await press("Keep it")
    expect(server.sent).toEqual([])
    await press("Hide this lesson")
    await userEvent.click(await screen.findByRole("button", { name: "Hide it" }))
    await waitFor(() => expect(server.sent[0].body).toEqual({ published: false }))
    expect(await screen.findByText(/Only leaders can see this/)).toBeInTheDocument()
  })

  it("names the Lifelines and the coming events that use it, before it's hidden or deleted", async () => {
    server.usedBy = {
      lifelines: ["Concepcion Lifeline", "Parang Lifeline"],
      events: [
        { name: "Friday Fellowship", day: manilaDay() },
        { name: "Youth Night", day: addDays(manilaDay(), 9) },
      ],
    }
    page(vine)
    for (const button of ["Hide this lesson", "Delete this lesson"]) {
      await userEvent.click(await screen.findByRole("button", { name: button }))
      const question = await screen.findByRole("alertdialog")
      expect(question).toHaveTextContent("Concepcion Lifeline and Parang Lifeline chose it. They'll read this week's lesson instead.")
      expect(question).toHaveTextContent(`It's for Friday Fellowship today and Youth Night on ${shortDay(addDays(manilaDay(), 9))}. People there will only get the Bible passage.`)
      expect(question).not.toHaveTextContent("this week's lesson. There's none")
      await press("Keep it")
    }
    expect(server.sent).toEqual([])
  })

  it("is hidden without a question when nobody uses it", async () => {
    page(vine)
    await userEvent.click(await screen.findByRole("button", { name: "Hide this lesson" }))
    await waitFor(() => expect(server.sent[0].body).toEqual({ published: false }))
    expect(screen.queryByRole("alertdialog")).toBeNull()
  })

  it("is deleted only after saying what goes and what stays", async () => {
    page(vine)
    await userEvent.click(await screen.findByRole("button", { name: "Delete this lesson" }))
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Meetings and events that used it stay")
    await press("Delete lesson")
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith("/admin/studies"))
    expect(server.studies.some((one) => one.id === vine.id)).toBe(false)
  })

  it("can still be changed when the rest of the library didn't load, and says that it didn't", async () => {
    server.instead = ({ url }) => (url === "/api/admin/studies" ? { status: 500, json: { error: "Couldn't load the lessons. Please try again." } } : null)
    page(vine)
    expect(await screen.findByText(/Couldn't load the lessons\. .*This may be out of date/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Make it this week's lesson" })).toBeDisabled()
    await press("Edit the lesson")
    const form = within(await screen.findByRole("dialog", { name: "Edit the lesson" }))
    expect(form.getByLabelText("Series")).toHaveValue("I am")
    await userEvent.click(form.getByRole("button", { name: "Close" }))

    server.instead = () => null
    await press("Refresh")
    await waitFor(() => expect(screen.getByRole("button", { name: "Make it this week's lesson" })).toBeEnabled())
  })

  it("says so when another leader deleted it", async () => {
    server.studies = []
    page(vine)
    expect(await screen.findByRole("heading", { name: "This lesson is gone" })).toBeInTheDocument()
  })
})
