// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { EventPage } from "@/components/admin/events/event-page"
import { EventsList } from "@/components/admin/events/events-list"
import { Arrived } from "@/components/public/check-in/arrived"
import { EventHero } from "@/components/public/event-hero"
import type { ConsoleEvent } from "@/lib/api-types"
import type { EventStudy, PublicEvent } from "@/lib/public-events"
import { aLibrary, asLeader, lesson, server } from "../helpers/lessons"

const TODAY = "2026-12-26"
const ID = "99999999-9999-4999-8999-999999999999"
const vine = lesson()
const draft = lesson({ id: "44444444-4444-4444-8444-444444444444", slug: "salt", title: "Salt", passage: "Matthew 5:13-16", series: null, position: null, published: false })

const event = (more: Partial<ConsoleEvent> = {}): ConsoleEvent => ({
  id: ID,
  name: "New Year Fellowship",
  description: null,
  day: "2027-01-31",
  startTime: "15:00:00",
  location: "CTJCC Marikina",
  mode: "checkin",
  visible: true,
  phase: "upcoming",
  attended: 0,
  registered: 0,
  headcount: null,
  doorClosedAt: null,
  doorClosedBy: null,
  complete: false,
  studyId: null,
  passage: null,
  ...more,
})

let events: ConsoleEvent[]
let hasStudy: boolean

beforeEach(() => {
  window.history.replaceState(null, "", "/admin/events")
  aLibrary({ ...vine }, { ...draft })
  events = [event()]
  hasStudy = true
  server.instead = ({ method, url }) => {
    if (url === "/api/admin/events" && method === "GET") return { json: { today: TODAY, events, hasDetails: true, hasStudy } }
    if (url.endsWith("/recap")) return { status: 500, json: { error: "Not part of this test." } }
    if (url.startsWith("/api/admin/events")) return { json: { ok: true, event: event() } }
    return null
  }
})
afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
  vi.unstubAllGlobals()
})

const showEvent = () => asLeader(<EventPage id={ID} origin="https://ctj.example" />)
const press = (name: string) => userEvent.click(screen.getByRole("button", { name }))
const pick = (name: string) => userEvent.click(screen.getByRole("radio", { name }))

describe("saying what we're studying", () => {
  it("starts at that question, and saves the lesson with its passage", async () => {
    showEvent()
    await userEvent.click(await screen.findByRole("button", { name: "Choose a lesson" }))
    await waitFor(() => expect(screen.getByRole("radio", { name: "Nothing yet" })).toHaveFocus())
    await pick("One of our lessons")
    await press("Save changes")
    expect(screen.getByText("Pick the lesson, or go back to Nothing yet.")).toBeInTheDocument()
    expect(server.sent).toEqual([])

    await userEvent.selectOptions(await screen.findByLabelText("Which lesson?"), "The vine (John 15:1-11)")
    await press("Save changes")
    await waitFor(() => expect(server.sent).toHaveLength(1))
    expect(server.sent[0]).toMatchObject({ method: "PATCH", body: { study_id: vine.id, passage: "John 15:1-11" } })
  })

  it("says what people see while the lesson is a draft", async () => {
    showEvent()
    await userEvent.click(await screen.findByRole("button", { name: "Choose a lesson" }))
    await pick("One of our lessons")
    await userEvent.selectOptions(await screen.findByLabelText("Which lesson?"), "Salt (Matthew 5:13-16)")
    expect(screen.getByText(/Until you show it, people only see the passage/)).toBeInTheDocument()
  })

  it("can be only a passage, or nothing again", async () => {
    events = [event({ studyId: vine.id, passage: "John 15:1-11" })]
    showEvent()
    await userEvent.click(await screen.findByRole("button", { name: "Edit event" }))
    expect(screen.getByRole("radio", { name: "One of our lessons" })).toBeChecked()
    await pick("Just a passage")
    fireEvent.change(screen.getByLabelText("Which passage?"), { target: { value: "Psalm 100" } })
    expect(await screen.findByRole("group", { name: "Psalm 100" })).toHaveTextContent("Make a joyful noise")
    await press("Save changes")
    await waitFor(() => expect(server.sent[0].body).toEqual({ study_id: null, passage: "Psalm 100" }))

    await userEvent.click(await screen.findByRole("button", { name: "Edit event" }))
    await pick("Nothing yet")
    await press("Save changes")
    await waitFor(() => expect(server.sent[1].body).toEqual({ study_id: null, passage: null }))
  })

  it("isn't carried over from last time, unlike the place", async () => {
    events = [event({ day: TODAY, phase: "today", studyId: vine.id, passage: "John 15:1-11" })]
    window.history.replaceState(null, "", "/admin/events?new=1")
    asLeader(<EventsList />)
    expect(await screen.findByRole("radio", { name: /Same as last time/ })).toBeChecked()
    expect(screen.getByLabelText(/Place/)).toHaveValue("CTJCC Marikina")
    expect(screen.getByRole("radio", { name: "Nothing yet" })).toBeChecked()
  })

  it("isn't asked before the database update has run", async () => {
    hasStudy = false
    showEvent()
    await userEvent.click(await screen.findByRole("button", { name: "Edit event" }))
    expect(await screen.findByLabelText("Name")).toBeInTheDocument()
    expect(screen.queryByText("What are we studying?")).toBeNull()
  })
})

describe("the event's page", () => {
  it("leads to the lesson, to get ready", async () => {
    events = [event({ studyId: vine.id, passage: "John 15:1-11" })]
    showEvent()
    const part = within(await screen.findByRole("region", { name: "What we're studying" }))
    expect(await part.findByRole("link", { name: /The vine/ })).toHaveAttribute("href", `/admin/studies/${vine.id}`)
  })

  it("still says the passage when the lesson couldn't be loaded", async () => {
    events = [event({ studyId: vine.id, passage: "John 15:1-11" })]
    const { instead } = server
    server.instead = (request) => (request.url === "/api/admin/studies" ? { status: 500, json: { error: "No." } } : instead(request))
    showEvent()
    expect(await screen.findByRole("link", { name: /We'll be in\s*John 15:1-11/ })).toHaveAttribute("href", "/bible/john/15?v=1-11")
  })

  it("says what we studied afterwards, and doesn't ask when nobody wrote it down", async () => {
    events = [event({ day: "2026-11-29", phase: "past", passage: "Psalm 100" })]
    showEvent()
    expect(await screen.findByRole("region", { name: "What we studied" })).toHaveTextContent("We were inPsalm 100")
    cleanup()
    events = [event({ day: "2026-11-29", phase: "past" })]
    showEvent()
    await screen.findByRole("heading", { name: "New Year Fellowship" })
    expect(screen.queryByText("What are we studying?")).toBeNull()
  })
})

describe("what people see", () => {
  const LESSON: EventStudy = { slug: "the-vine", passage: "John 15:1-11", href: "/study/the-vine" }
  const CHAPTER: EventStudy = { slug: null, passage: "Psalm 100", href: "/bible/psalms/100" }
  const onDay = (day: string, study: EventStudy | null): PublicEvent => ({
    id: ID, name: "Christmas Fellowship", day, startTime: null, location: null, mode: "checkin", window: "open", study,
  })

  it("is on the card: what we'll be in, and on the day what we're in", () => {
    const { rerender } = render(<EventHero event={onDay("2027-01-31", CHAPTER)} today={TODAY} />)
    expect(screen.getByRole("link", { name: "We'll be in Psalm 100" })).toHaveAttribute("href", "/bible/psalms/100")
    rerender(<EventHero event={onDay(TODAY, LESSON)} today={TODAY} />)
    expect(screen.getByRole("link", { name: "Today we're in John 15:1-11" })).toHaveAttribute("href", "/study/the-vine")
    rerender(<EventHero event={onDay(TODAY, null)} today={TODAY} />)
    expect(screen.queryByRole("link")).toBeNull()
  })

  it("is right under the pass, one tap from the words, without losing the pass", () => {
    const arrived = (study: EventStudy | null) => (
      <Arrived
        event={onDay(TODAY, study)}
        next={null}
        passes={[{ memberId: "bea", firstName: "Bea", lastInitial: "S.", attendedAt: `${TODAY}T07:12:00Z`, already: false, arrival: 7, group: "youth", firstTime: false }]}
        announce={false}
        remembered={[]}
        ownPhone
        onForgotten={() => {}}
        onNotRemembered={() => {}}
        onNextPerson={() => {}}
      />
    )
    const { rerender } = render(arrived(LESSON))
    const link = screen.getByRole("link", { name: /Today we're in\s*John 15:1-11/ })
    expect(link).toHaveAttribute("href", "/study/the-vine#read")
    expect(link).toHaveAttribute("target", "_blank")
    // After the pass, before everything else.
    expect(screen.getByRole("list").compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(link.compareDocumentPosition(screen.getByRole("button", { name: "Check in someone else" }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING)

    rerender(arrived(CHAPTER))
    expect(screen.getByRole("link", { name: /Psalm 100/ })).toHaveAttribute("href", "/bible/psalms/100")
    rerender(arrived(null))
    expect(screen.queryByText("Today we're in")).toBeNull()
  })
})
