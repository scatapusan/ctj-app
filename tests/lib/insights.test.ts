import { describe, it, expect } from "vitest"
import {
  ageGroup,
  allowedGap,
  buildTimeline,
  careKind,
  isListComplete,
  treatAsMinor,
  upcomingBirthdays,
  type InsightEvent,
} from "@/lib/insights"

const TODAY = "2026-12-25"

const event = (id: string, day: string, over: Partial<InsightEvent> = {}): InsightEvent => ({
  id,
  name: `Fellowship ${id}`,
  event_date: day,
  ...over,
})

/** Monthly fellowships, as this ministry really runs. Nobody counted the room. */
const UNCOUNTED = [
  event("feb", "2026-02-22"),
  event("mar", "2026-03-31"),
  event("jun", "2026-06-28"),
  event("sep", "2026-09-27"),
  event("nov", "2026-11-22"),
]
/** The same year, had every door been closed with a headcount matching the list. */
const COUNTED = UNCOUNTED.map((e) => ({ ...e, headcount: 2 }))

const attend = (member: string, ids: string, status = "attended") =>
  ids.split(" ").map((event_id) => ({ member_id: member, event_id, status }))

/** Keeps every past event "held" even when the person under test skipped it. */
const CROWD = attend("crowd", "feb mar jun sep nov")
const on = (today = TODAY) => ({ today })

describe("a person's record", () => {
  it("counts events attended and when they were last seen", () => {
    const { progress } = buildTimeline(COUNTED, [...CROWD, ...attend("ana", "feb sep nov")], on())
    expect(progress("ana")).toMatchObject({ steps: 3, missed: 0, unsure: 0, eventsAgo: 0 })
    expect(progress("ana").first?.id).toBe("feb")
    expect(progress("ana").last?.id).toBe("nov")
  })

  it("does not count signing up as coming", () => {
    const rows = [...CROWD, ...attend("cara", "feb"), ...attend("cara", "nov", "registered")]
    expect(buildTimeline(COUNTED, rows, on()).progress("cara")).toMatchObject({ steps: 1, eventsAgo: 4 })
  })

  it("treats rows from before the status column as real check-ins", () => {
    const { progress } = buildTimeline(COUNTED, [{ member_id: "old", event_id: "feb" }], on())
    expect(progress("old").steps).toBe(1)
  })

  it("ignores an event nobody came to, so a cancelled night is not a missed one", () => {
    const events = [...COUNTED, event("cancelled", "2026-12-13", { headcount: 0 })]
    const { held, progress } = buildTimeline(events, [...CROWD, ...attend("dan", "nov")], on())
    expect(held.map((e) => e.id)).not.toContain("cancelled")
    expect(progress("dan").eventsAgo).toBe(0)
  })

  it("does not call someone absent from an event that is still going on", () => {
    const events = [...COUNTED, event("tonight", TODAY, { headcount: 1 })]
    const rows = [...CROWD, ...attend("crowd", "tonight"), ...attend("eli", "sep nov")]
    expect(buildTimeline(events, rows, on()).progress("eli")).toMatchObject({ missed: 0, unsure: 0 })
  })

  it("never counts a retreat as missed", () => {
    const events = [event("a", "2026-06-28", { headcount: 2 }), event("r", "2026-08-30", { headcount: 1, registration_mode: "retreat" })]
    const rows = [...attend("crowd", "a r"), ...attend("fay", "a")]
    expect(buildTimeline(events, rows, on()).progress("fay")).toMatchObject({ missed: 0, unsure: 0 })
  })

  it("is empty for someone who never came", () => {
    expect(buildTimeline(COUNTED, CROWD, on()).progress("gil")).toMatchObject({ steps: 0, first: null, last: null })
  })
})

describe("when a door list can be trusted", () => {
  it("allows two people, or one in ten, whichever is more", () => {
    expect(allowedGap(12)).toBe(2)
    expect(allowedGap(40)).toBe(4)
    expect(isListComplete(34, 32)).toBe(true)
    expect(isListComplete(34, 27)).toBe(false)
    expect(isListComplete(10, 12)).toBe(true)
    // Counted after most had gone home. That says nothing about who was missing.
    expect(isListComplete(6, 19)).toBe(false)
    expect(isListComplete(0, 5)).toBe(false)
  })

  it("is never assumed when nobody counted the room", () => {
    expect(isListComplete(null, 40)).toBe(false)
    expect(isListComplete(undefined, 40)).toBe(false)
  })

  it("calls it missed only when the list was complete", () => {
    const rows = [...CROWD, ...attend("ben", "feb mar jun")]
    expect(buildTimeline(COUNTED, rows, on()).progress("ben")).toMatchObject({ missed: 2, unsure: 0 })
    // The same person, the same record, but nobody counted: we don't know.
    expect(buildTimeline(UNCOUNTED, rows, on()).progress("ben")).toMatchObject({ missed: 0, unsure: 2 })
  })
})

describe("who a leader should reach out to", () => {
  const kind = (steps: number, missed: number, unsure: number, eventsAgo = missed + unsure) =>
    careKind({ steps, missed, unsure, eventsAgo, first: null, last: null })

  it("welcomes someone new while it is still fresh", () => {
    expect(kind(1, 0, 0)).toBe("first-timer")
    expect(kind(1, 1, 0)).toBe("first-timer")
    expect(kind(1, 2, 0)).toBe("missing")
  })

  it("never flags one missed month", () => {
    expect(kind(4, 1, 0)).toBe("steady")
    expect(kind(4, 0, 1)).toBe("steady")
  })

  it("separates people we know were away from people the list may have missed", () => {
    expect(kind(4, 2, 0)).toBe("missing")
    expect(kind(4, 1, 1)).toBe("unsure")
    expect(kind(4, 0, 2)).toBe("unsure")
  })

  it("does not keep last year's absences on this week's list", () => {
    expect(kind(4, 7, 0)).toBe("away")
  })

  it("does not accuse anyone from 2026's incomplete lists", () => {
    const rows = [...CROWD, ...["p", "q", "r"].flatMap((p) => attend(p, "feb mar jun"))]
    const { progress } = buildTimeline(UNCOUNTED, rows, on())
    for (const person of ["p", "q", "r"]) expect(careKind(progress(person))).toBe("unsure")
  })
})

describe("new faces", () => {
  it("are people whose first event was this one", () => {
    const rows = [...attend("a", "feb mar nov"), ...attend("b", "mar"), ...attend("c", "nov"), ...attend("d", "nov", "registered")]
    const { firstTimers } = buildTimeline(UNCOUNTED, rows, on())
    expect(firstTimers("mar")).toEqual(["b"])
    expect(firstTimers("nov")).toEqual(["c"])
  })

  it("do not include long-time members checking in here for the first time", () => {
    const joinedOn = new Map([
      ["veteran", "2026-04-02"], // brought over from the old app
      ["newbie", "2026-11-22"],
    ])
    const rows = [...attend("veteran", "nov"), ...attend("newbie", "nov")]
    const { firstTimers } = buildTimeline(UNCOUNTED, rows, { today: TODAY, joinedOn })
    expect(firstTimers("nov")).toEqual(["newbie"])
  })
})

describe("birthdays", () => {
  it("lists the ones up to a day, soonest first, with the age being turned", () => {
    const people = [
      { name: "Later", birthdate: "2004-01-10" },
      { name: "Today", birthdate: "2010-12-25" },
      { name: "After the fellowship", birthdate: "2004-02-01" },
      { name: "Unknown", birthdate: null },
    ]
    expect(upcomingBirthdays(people, "2027-01-24", TODAY).map((b) => [b.person.name, b.inDays, b.turning])).toEqual([
      ["Today", 0, 16],
      ["Later", 16, 23],
    ])
  })
})

describe("ages", () => {
  it("follow the ministry's brackets", () => {
    expect(ageGroup("2015-01-01", TODAY)).toBe("kids")
    expect(ageGroup("2003-12-26", TODAY)).toBe("youth") // 22 until tomorrow
    expect(ageGroup("2003-12-25", TODAY)).toBe("ya") // 23 today
    expect(ageGroup(null, TODAY)).toBeNull()
  })

  it("protect anyone whose birthday we don't know", () => {
    expect(treatAsMinor(null, TODAY)).toBe(true)
    expect(treatAsMinor("2008-12-26", TODAY)).toBe(true) // 17
    expect(treatAsMinor("2008-12-25", TODAY)).toBe(false) // 18 today
  })
})

describe("who counts as new", () => {
  const made = (member: string, event_id: string, day: string, status = "attended") => ({
    member_id: member,
    event_id,
    status,
    checked_in_at: `${day}T04:00:00Z`,
  })
  const events = [
    event("feb", "2026-02-21"),
    event("nov", "2026-11-22"),
    event("retreat", "2026-12-01", { registration_mode: "retreat" }),
  ]

  it("includes someone who signed up weeks before their first retreat", () => {
    const rows = [...attend("crowd", "feb nov"), made("lea", "retreat", "2026-11-05"), made("crowd", "retreat", "2026-11-05")]
    const joinedOn = new Map([["lea", "2026-11-05"], ["crowd", "2026-02-21"]])
    const { firstTimers, care } = buildTimeline(events, rows, { today: TODAY, joinedOn })
    expect(firstTimers("retreat")).toEqual(["lea"])
    expect(care("lea")).toBe("first-timer")
  })

  it("includes someone who signed up for a retreat and came to a fellowship first", () => {
    // On file since October, for a retreat that isn't until later, or that they couldn't go to.
    const rows = [...attend("crowd", "feb nov"), ...attend("lea", "nov"), ...attend("lea", "retreat", "registered")]
    const joinedOn = new Map([["lea", "2026-10-03"], ["crowd", "2026-02-21"]])
    const { firstTimers, care } = buildTimeline(events, rows, { today: TODAY, joinedOn })
    expect(firstTimers("nov")).toEqual(["lea"])
    expect(care("lea")).toBe("first-timer")
  })

  it("leaves out people whose records were brought over long after the event", () => {
    const rows = [made("cess", "feb", "2026-04-02"), made("bea", "feb", "2026-04-02")]
    const joinedOn = new Map([["cess", "2026-04-02"], ["bea", "2026-04-02"]])
    const { firstTimers, care } = buildTimeline(events, rows, { today: "2026-03-01", joinedOn })
    expect(firstTimers("feb")).toEqual([])
    expect(care("cess")).toBe("steady")
  })

  it("includes someone a leader added a few days late", () => {
    const joinedOn = new Map([["late", "2026-11-25"]])
    expect(buildTimeline(events, [made("late", "nov", "2026-11-22")], { today: TODAY, joinedOn }).firstTimers("nov")).toEqual(["late"])
  })

  it("lasts until they've had two fellowships to come back to, whatever retreats fall between", () => {
    const year = [event("oct", "2026-10-30"), event("r", "2026-11-14", { registration_mode: "retreat" }), event("nov", "2026-11-27"), event("dec", TODAY)]
    const rows = [...attend("crowd", "oct r nov dec"), ...attend("adrian", "oct")]
    expect(buildTimeline(year, rows, on()).care("adrian")).toBe("first-timer")
    expect(buildTimeline(year, rows, on("2026-12-26")).care("adrian")).toBe("unsure")
  })
})
