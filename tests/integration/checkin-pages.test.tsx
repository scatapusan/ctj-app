// @vitest-environment jsdom
import { randomUUID } from "node:crypto"
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})
/** The browser loading the page again. */
const loadAgain = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`)
  },
}))

import { clearCookies, cookieValue, jar, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { rememberPeople } from "@/lib/people-cookie"
import { DELETE as takeBack, POST as checkIn } from "@/app/api/attend/check-in/route"
import { POST as going } from "@/app/api/attend/going/route"
import { POST as lookup } from "@/app/api/attend/lookup/route"
import { POST as register } from "@/app/api/attend/register/route"
import { Attend } from "@/app/attend/attend"
import Home from "@/app/page"

/**
 * The front page, and the page the QR code at the door opens. Called the way
 * Next does, against a real database, and rendered: what does someone standing
 * there get to see?
 */

const app = startApp()
const today = manilaDay()
/** Events a test adds, taken away after it. */
const added: string[] = []

async function addEvent(name: string, day: string, { mode = "checkin", hidden = false, starts = null as string | null } = {}) {
  const [{ id }] = await app.sql<{ id: string }>(
    "insert into events (name, event_date, registration_mode, is_active, start_time) values ($1, $2, $3, $4, $5) returning id",
    [name, day, mode, !hidden, starts],
  )
  added.push(id)
  return id
}
/** The app's own clock, at some time today or on another day. */
const at = (clock: string, day = today) => vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${day}T${clock}:00+08:00`) })
const hide = (id: string, hidden = true) => app.sql("update events set is_active = $2 where id = $1", [id, !hidden])
const idOf = async (email: string) => (await app.sql<{ id: string }>("select id from members where email = $1", [email]))[0].id

const openHome = async () => render(await Home())
const openAttend = async (address: Record<string, string> = {}) => render(await Attend({ params: address }))
const heading = () => screen.getByRole("heading", { level: 1 }).textContent
/** The names under one of the front page's list titles. */
const under = (title: string) =>
  within(screen.getByRole("heading", { name: title }).parentElement!)
    .getAllByRole("listitem")
    .map((item) => item.textContent)

/** Somebody comes back to the page. It asks the server for the time first. */
/** It asks what time it is, and then if the page is there, before it loads one. */
const comeBack = () =>
  act(async () => {
    fireEvent(document, new Event("visibilitychange"))
    await new Promise((resolve) => setTimeout(resolve, 5))
  })
function answerTheTime() {
  const real = globalThis.fetch
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    String(input) === "/api/now"
      ? Promise.resolve(Response.json({ now: Date.now() }))
      : init?.method === "HEAD" && String(input) === window.location.href
        ? Promise.resolve(new Response(null))
        : real(input, init),
  )
}

/** Some of the database stops answering. */
function lose(path: RegExp) {
  vi.spyOn(console, "error").mockImplementation(() => {})
  const real = globalThis.fetch
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    path.test(String(input)) ? Promise.reject(new TypeError("connection reset")) : real(input, init),
  )
}

beforeEach(() => {
  clearCookies()
  answerTheTime()
  loadAgain.mockReset()
  window.sessionStorage.clear()
  const { location } = window
  vi.stubGlobal("location", new Proxy({}, { get: (_, name) => (name === "reload" ? loadAgain : Reflect.get(location, name)) }))
  window.scrollTo = vi.fn()
  // Supabase takes the pretend browser for a real one with too many copies of itself.
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(async () => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  await app.sql("delete from events where id = any($1)", [added.splice(0)])
  await hide(app.todayEventId, false)
})

describe("the front page", () => {
  it("has today's event first, and its buttons open that one", async () => {
    await openHome()
    expect(heading()).toBe("Christmas Fellowship")
    expect(screen.getByRole("link", { name: "I'm here" })).toHaveAttribute("href", `/attend?event=${app.todayEventId}`)
    expect(screen.getByRole("link", { name: "I'm new here" })).toHaveAttribute("href", `/attend?event=${app.todayEventId}&new=1`)
    expect(under("Coming up")).toEqual([expect.stringContaining("New Year Fellowship")])
  })

  it("keeps what's on today and what's coming apart", async () => {
    await addEvent("Another Thing Today", today)
    await addEvent("Day Retreat", today, { mode: "retreat" })
    await openHome()
    // Which of two fellowships comes first doesn't matter. The retreat has its own sign-up.
    expect(["Christmas Fellowship", "Another Thing Today"]).toContain(heading())
    expect(under("Also today")).toHaveLength(2)
    expect(under("Also today").join()).toContain("Day Retreat")
    expect(under("Coming up")).toEqual([expect.stringContaining("New Year Fellowship")])
  })

  it("never shows an event that's hidden", async () => {
    await addEvent("Cancelled Tomorrow", addDays(today, 1), { hidden: true })
    await hide(app.todayEventId)
    await openHome()
    expect(heading()).toBe("New Year Fellowship")
    expect(document.body).not.toHaveTextContent(/Cancelled|Christmas/)
  })

  it("offers last night's in the morning after, and says so", async () => {
    await hide(app.todayEventId)
    const lastNight = await addEvent("Overnight", addDays(today, -1), { starts: "20:00" })
    at("08:00")
    await openHome()
    expect(heading()).toBe("Overnight")
    expect(screen.getByRole("link", { name: "I'm here" })).toHaveAttribute("href", `/attend?event=${lastNight}`)
    expect(screen.getByText(/began last night/)).toBeInTheDocument()
    cleanup()
    at("12:00")
    await openHome()
    expect(heading()).toBe("New Year Fellowship")
  })

  it("mentions how many are coming only once it's an invitation", async () => {
    await hide(app.todayEventId)
    const soon = await addEvent("Sooner", addDays(today, 2))
    const say = (howMany: number) =>
      app.sql("insert into attendance (member_id, event_id, status) select id, $1, 'registered' from members order by id limit $2 on conflict do nothing", [soon, howMany])
    await say(4)
    await openHome()
    expect(screen.queryByText(/people are coming/)).toBeNull()
    cleanup()
    await say(5)
    await openHome()
    expect(screen.getByText("5 people are coming")).toBeInTheDocument()
  })

  it("doesn't promise anything it can't keep when it couldn't load", async () => {
    lose(/\/rest\/v1\/events/)
    await openHome()
    expect(heading()).toBe("Are you here?")
    expect(screen.getByText(/Tap I'm here to try again, or go to a leader at the door/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "I'm here" })).toHaveAttribute("href", "/attend?")
  })
})

describe("the QR code at the door", () => {
  it("opens today's event by itself", async () => {
    await openAttend()
    expect(heading()).toBe("Who's checking in?")
    expect(screen.getByText("Christmas Fellowship")).toBeInTheDocument()
  })

  it("asks which one when there are two, and says so when there are none", async () => {
    await addEvent("Another Thing Today", today)
    await openAttend()
    expect(heading()).toBe("Which one are you at?")
    cleanup()
    await hide(added.pop()!)
    await hide(app.todayEventId)
    await openAttend()
    expect(heading()).toBe("There's no fellowship today.")
    expect(screen.getByRole("heading", { name: "New Year Fellowship" })).toBeInTheDocument()
  })

  it("sends people to a retreat's own page", async () => {
    const retreat = await addEvent("Retreat Today", today, { mode: "retreat" })
    await expect(openAttend({ event: retreat })).rejects.toThrow(`redirected to /retreat?event=${retreat}`)
  })
})

describe("a link to one event", () => {
  it("that's hidden doesn't open it, or say what it was", async () => {
    const cancelled = await addEvent("Cancelled Tonight", today, { hidden: true })
    await openAttend({ event: cancelled })
    expect(heading()).toBe("We can't find this event.")
    expect(document.body).not.toHaveTextContent("Cancelled Tonight")
    // Whoever scanned an old code is still pointed to what's on.
    expect(screen.getByRole("link", { name: "Check in here" })).toHaveAttribute("href", `/attend?event=${app.todayEventId}`)
  })

  it("that couldn't be looked up doesn't claim the link is an old one", async () => {
    // The list came back. The question about this one didn't.
    const past = await addEvent("Long Ago", addDays(today, -40))
    lose(new RegExp(`/rest/v1/events.*id=eq\\.${past}`))
    await openAttend({ event: past })
    expect(heading()).toBe("We couldn't load the event.")
    expect(screen.getByText("Try again")).toHaveAttribute("href", "")
  })
})

describe("more than one", () => {
  const imHere = () => screen.getByRole("link", { name: "I'm here" }).getAttribute("href")

  it("on a day is about the one that's on, whichever a leader made first", async () => {
    await hide(app.todayEventId)
    const worship = await addEvent("Evening Worship", today, { starts: "18:00" })
    const training = await addEvent("Morning Training", today, { starts: "10:00" })
    for (const [clock, name, id] of [["10:30", "Morning Training", training], ["17:30", "Evening Worship", worship]] as const) {
      at(clock)
      await openHome()
      expect(heading()).toBe(name)
      expect(imHere()).toBe(`/attend?event=${id}`)
      cleanup()
      await openAttend()
      expect(heading()).toBe("Who's checking in?")
      expect(screen.getByText(name)).toBeInTheDocument()
      // The one who sets up the chairs for the other one.
      expect(screen.getByRole("link", { name: "Not this one?" })).toHaveAttribute("href", "/attend?pick=1&here=1")
      cleanup()
    }
    await openAttend({ pick: "1", here: "1" })
    expect(heading()).toBe("Which one are you at?")
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(
      expect.arrayContaining([`/attend?event=${training}&here=1&sure=${today}`, `/attend?event=${worship}&here=1&sure=${today}`]),
    )
  })

  it("at the same time is something only they can say", async () => {
    await hide(app.todayEventId)
    await addEvent("Early Training", today, { starts: "13:00" })
    await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    at("14:30")
    await openHome()
    expect(imHere()).toBe("/attend?")
    expect(screen.getByText(/There's more than one on today/)).toBeInTheDocument()
    cleanup()
    await openAttend()
    expect(heading()).toBe("Which one are you at?")
  })

  it("around midnight is still the one that began before it", async () => {
    await hide(app.todayEventId)
    const watchNight = await addEvent("Watch Night", addDays(today, -1), { starts: "23:30" })
    const newYear = await addEvent("New Year Service", today, { starts: "09:00" })
    at("00:10")
    await openHome()
    expect(heading()).toBe("Watch Night")
    expect(screen.getByText("On right now")).toBeInTheDocument()
    expect(screen.queryByText("Yesterday")).toBeNull()
    expect(imHere()).toBe(`/attend?event=${watchNight}`)
    expect(under("Also today")).toEqual([expect.stringContaining("New Year Service")])
    cleanup()
    await openAttend({ here: "1" })
    expect(heading()).toBe("Who's checking in?")
    expect(screen.getByText("Watch Night")).toBeInTheDocument()
    cleanup()
    at("08:10")
    await openHome()
    expect(heading()).toBe("New Year Service")
    expect(imHere()).toBe(`/attend?event=${newYear}`)
  })

  it("goes on to the next one when a leader has closed the door of the first", async () => {
    await hide(app.todayEventId)
    const training = await addEvent("Morning Training", today, { starts: "10:00" })
    const fellowship = await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    await app.sql("update events set door_closed_at = now() where id = $1", [training])
    at("12:30")
    await openHome()
    expect(heading()).toBe("Afternoon Fellowship")
    expect(screen.getByRole("link", { name: "I'm coming" })).toHaveAttribute("href", `/attend?event=${fellowship}&going=1`)
    cleanup()
    at("14:10")
    await openAttend({ here: "1" })
    expect(heading()).toBe("Who's checking in?")
    expect(screen.getByText("Afternoon Fellowship")).toBeInTheDocument()
    cleanup()
    // Whoever still needs it has its own link, and once the other one is on, they say that they mean it. And by itself it stays the one of that day.
    at("12:30")
    await openAttend({ event: training })
    expect(heading()).toBe("Who's checking in?")
    cleanup()
    at("14:10")
    await openAttend({ event: training })
    expect(heading()).toBe("Which one are you at?")
    expect(screen.getByRole("link", { name: /Morning Training/ })).toHaveAttribute("href", `/attend?event=${training}&sure=${today}`)
    cleanup()
    await openAttend({ event: training, sure: today })
    expect(heading()).toBe("Who's checking in?")
    cleanup()
    await hide(fellowship)
    await openHome()
    expect(heading()).toBe("Morning Training")
  })

  it("is about the retreat once the morning's training is over", async () => {
    await hide(app.todayEventId)
    const training = await addEvent("Morning Training", today, { starts: "10:00" })
    const retreat = await addEvent("Summer Retreat", today, { mode: "retreat", starts: "14:00" })
    at("12:00")
    await openHome()
    expect(heading()).toBe("Morning Training")
    cleanup()
    await app.sql("update events set door_closed_at = now() where id = $1", [training])
    at("13:30")
    await openHome()
    expect(heading()).toBe("Summer Retreat")
    expect(screen.queryByRole("link", { name: "I'm here" })).toBeNull()
    cleanup()
    await app.sql("delete from events where id = $1", [retreat])
    await openHome()
    expect(heading()).toBe("Morning Training")
  })

  it("asks for a page that knows what's on, the moment that changes", async () => {
    await hide(app.todayEventId)
    await addEvent("Morning Training", today, { starts: "10:00" })
    await addEvent("Evening Worship", today, { starts: "18:00" })
    at("10:30")
    // This week's lesson comes a moment after the rest.
    await act(openHome)
    at("15:59")
    await comeBack()
    expect(loadAgain).not.toHaveBeenCalled()
    at("16:00")
    await comeBack()
    expect(loadAgain).toHaveBeenCalledTimes(1)
  })
})

describe("something at 12:30 AM", () => {
  it("has people at the door on the evening before", async () => {
    await hide(app.todayEventId)
    const id = await addEvent("Midnight Prayer", addDays(today, 1), { starts: "00:30" })
    const bea = await idOf("bea.santiago@example.com")
    const comeIn = async () => (await checkIn(request("POST", { eventId: id, memberIds: [bea] }))).status
    at("23:59", addDays(today, -1))
    expect(await comeIn()).toBe(409)
    at("20:00")
    await openAttend()
    expect(heading()).toBe("It's tomorrow.")
    expect(screen.getByRole("link", { name: "I'm here already" })).toBeInTheDocument()
    cleanup()
    at("23:40")
    await openHome()
    expect(heading()).toBe("Midnight Prayer")
    expect(screen.getByRole("link", { name: "I'm here" })).toHaveAttribute("href", `/attend?event=${id}`)
    cleanup()
    await openAttend()
    expect(heading()).toBe("Who's checking in?")
    expect(await comeIn()).toBe(200)
  })
})

describe("\"I'm here already\", tapped at home", () => {
  const rowsOf = (id: string) => app.sql("select status, attended_at from attendance where event_id = $1", [id])
  const send = async (method: "POST" | "DELETE", eventId: string, person: string) =>
    (await (method === "POST" ? checkIn : takeBack)(request(method, { eventId, memberIds: [person] }))).status

  it("says that they're in, and can be taken back until the doors open", async () => {
    await hide(app.todayEventId)
    const id = await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    const bea = await idOf("bea.santiago@example.com")
    await rememberPeople([bea])
    at("09:00")
    expect(await send("POST", id, bea)).toBe(200)
    // The link again, a minute later. It used to say "Coming", also to who's there and sets up the chairs.
    await openAttend({ event: id })
    expect(heading()).toBe("You're in, Bea!")
    expect(screen.getByRole("button", { name: "I'm not there yet" })).toBeInTheDocument()
    cleanup()
    // "I can't make it after all" from a page that's older than that doesn't say it worked.
    expect(await reply(await going(request("POST", { eventId: id, memberIds: [bea], going: false })))).toMatchObject({ status: 409, body: { code: "HERE" } })
    expect(await rowsOf(id)).toMatchObject([{ status: "attended" }])

    expect(await send("DELETE", id, bea)).toBe(200)
    expect(await rowsOf(id)).toEqual([])
    await openAttend({ event: id })
    expect(heading()).toBe("It's today at 3 PM.")
    cleanup()

    // Whoever had said that they're coming still is.
    at("09:10")
    await going(request("POST", { eventId: id, memberIds: [bea], going: true }))
    at("09:20")
    await send("POST", id, bea)
    expect(await send("DELETE", id, bea)).toBe(200)
    expect(await rowsOf(id)).toEqual([{ status: "registered", attended_at: null }])

    // "I'm coming" on a page that was open since before doesn't say Coming either.
    await send("POST", id, bea)
    expect(await reply(await going(request("POST", { eventId: id, memberIds: [bea], going: true })))).toMatchObject({ status: 409, body: { code: "HERE" } })
    expect(await send("DELETE", id, bea)).toBe(200)

    // With the doors open it's up to a leader, or anyone could take their friends off the list.
    await send("POST", id, bea)
    at("14:00")
    await openAttend({ event: id })
    expect(heading()).toBe("You're in, Bea!")
    expect(screen.queryByRole("button", { name: "I'm not there yet" })).toBeNull()
    expect(await send("DELETE", id, bea)).toBe(409)
    expect(await rowsOf(id)).toMatchObject([{ status: "attended" }])
  })
})

describe("\"I'm not there yet\"", () => {
  it("is there too for whoever had to tap twice because the first answer got lost", async () => {
    await hide(app.todayEventId)
    const id = await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    const bea = await idOf("bea.santiago@example.com")
    const own = (more = {}) => checkIn(request("POST", { eventId: id, memberIds: [bea], ...more }))
    at("09:00")
    await own()
    clearCookies()
    // Nine minutes later. One of the page's tries was then, and it doesn't know which one got there.
    at("09:09")
    for (const triedMs of [[9 * 60_000], [10 * 60_000, 9 * 60_000, 60_000]]) {
      expect((await reply(await own({ triedMs }))).body.passes, String(triedMs)).toMatchObject([{ already: true, mine: true }])
      clearCookies()
    }
    // From before they first tried, or minutes after: somebody at home typed her email without signal, and then she really came.
    for (const triedMs of [undefined, 540_000, "540000", [], [0, -5, "540000", null], [60_000], [12 * 60_000], [1, 2, 3, 9 * 60_000]]) {
      expect((await reply(await own({ triedMs }))).body.passes, JSON.stringify(triedMs)).toMatchObject([{ already: true, mine: false }])
    }
  })

  const asked = async (id: string, person: string) => reply(await takeBack(request("DELETE", { eventId: id, memberIds: [person] })))
  const here = (id: string) => app.sql<{ first_name: string }>("select first_name from attendance a join members m on m.id = a.member_id where a.event_id = $1 and a.status = 'attended' order by 1", [id])

  it("works only where they checked in, and not for what a leader tapped", async () => {
    await hide(app.todayEventId)
    const id = await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    const bea = await idOf("bea.santiago@example.com")
    const own = () => checkIn(request("POST", { eventId: id, memberIds: [bea] }))
    at("12:30")
    expect((await reply(await own())).body.passes).toMatchObject([{ mine: true }])
    // A friend at home, who knows Bea's email.
    const marks = cookieValue("ctj_marks")!
    clearCookies()
    expect(await asked(id, bea)).toMatchObject({ status: 409, body: { error: "Tell a leader, and they'll take you off the list." } })
    await rememberPeople([bea])
    await openAttend({ event: id })
    expect(heading()).toBe("You're in, Bea!")
    expect(screen.queryByRole("button", { name: /not there yet/ })).toBeNull()
    cleanup()
    expect(await here(id)).toEqual([{ first_name: "Bea" }])
    // A leader takes her off, and taps her in when she's really there. That's not the mark she made at home.
    await app.sql("delete from attendance where event_id = $1", [id])
    await app.sql("insert into attendance (event_id, member_id, checked_in_at, attended_at) values ($1, $2, now(), now())", [id, bea])
    jar.set("ctj_marks", marks)
    expect((await asked(id, bea)).status).toBe(409)
    expect(await here(id)).toEqual([{ first_name: "Bea" }])
  })

  it("keeps asking the others on a family's phone if they're coming", async () => {
    await hide(app.todayEventId)
    const id = await addEvent("Afternoon Fellowship", today, { starts: "15:00" })
    const [bea, marco] = [await idOf("bea.santiago@example.com"), await idOf("marco.salonga@example.com")]
    await rememberPeople([bea, marco])
    at("09:00")
    await checkIn(request("POST", { eventId: id, memberIds: [bea] }))
    await openAttend({ event: id, going: "1" })
    expect(heading()).toBe("It's today at 3 PM.")
    expect(screen.getByRole("link", { name: /Bea S\.\s*Here since 9:00 AM/ })).toHaveAttribute("href", `/attend?event=${id}&here=1&pass=${bea}`)
    expect(screen.getByRole("button", { name: "Bea isn't there yet" })).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: "Are you coming, Marco?" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "I'm coming" })).toBeInTheDocument()
    cleanup()
    // Both of them there: then it's their passes, and each has their own way back.
    await checkIn(request("POST", { eventId: id, memberIds: [marco] }))
    await openAttend({ event: id })
    expect(heading()).toBe("You're all checked in!")
    expect(screen.getByRole("button", { name: "Marco isn't there yet" })).toBeInTheDocument()
    expect((await asked(id, marco)).status).toBe(200)
    expect(await here(id)).toEqual([{ first_name: "Bea" }])
  })
})

describe("on a phone, hours before it starts", () => {
  const atThree = async () => {
    await hide(app.todayEventId)
    at("10:00")
    return addEvent("Afternoon Fellowship", today, { starts: "15:00" })
  }

  it("a first-timer who tapped too soon can take that back too", async () => {
    const id = await atThree()
    const card = { eventId: id, clientId: randomUUID(), member: { first_name: "Tala", last_name: "Reyes", birthdate: "2001-05-05" }, email: "tala.reyes@example.com", privacyConsent: true }
    const { body } = await reply(await register(request("POST", card)))
    expect(body.passes).toMatchObject([{ firstName: "Tala", firstTime: true, mine: true }])
    const { memberId } = body.passes[0]
    expect((await takeBack(request("DELETE", { eventId: id, memberIds: [memberId] }))).status).toBe(200)
    expect(await app.sql("select 1 from attendance where event_id = $1", [id])).toEqual([])
    await app.sql("delete from members where id = $1", [memberId])
  })

  it("whoever looks themselves up again can still take it back, in that browser", async () => {
    const id = await atThree()
    const bea = await idOf("bea.santiago@example.com")
    await checkIn(request("POST", { eventId: id, memberIds: [bea] }))
    const find = async () => (await reply(await lookup(request("POST", { eventId: id, query: "bea.santiago@example.com" })))).body.people
    expect(await find()).toMatchObject([{ state: "attended", mine: true }])
    clearCookies()
    expect((await find())[0]).not.toHaveProperty("mine")
  })

  it("somebody it doesn't know can say they're coming, though everyone it knows is in", async () => {
    const id = await atThree()
    const [bea, marco] = [await idOf("bea.santiago@example.com"), await idOf("marco.salonga@example.com")]
    await rememberPeople([bea, marco])
    await checkIn(request("POST", { eventId: id, memberIds: [bea, marco] }))
    // The link shows their passes, and a way to say who comes later.
    await openAttend({ event: id })
    expect(heading()).toBe("You're all checked in!")
    expect(screen.getByRole("link", { name: "Someone else is coming later" })).toHaveAttribute("href", `/attend?event=${id}&going=1`)
    cleanup()
    // "I'm coming" on the front page used to show a brother's pass, and the way on from there checked her in.
    await openAttend({ event: id, going: "1" })
    expect(heading()).toBe("It's today at 3 PM.")
    expect(screen.getByRole("link", { name: /Bea S\./ })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Someone else is coming" }))
    expect(screen.getByRole("dialog", { name: "Who's coming?" })).toBeInTheDocument()
    cleanup()
    // And "Pass" opens the pass, not a list to pick it from again.
    await openAttend({ event: id, here: "1", pass: marco })
    expect(heading()).toBe("You're in, Marco!")
    expect(screen.queryByText("Bea S.")).toBeNull()
  })
})

describe("hours before it starts", () => {
  const atThree = async () => {
    await hide(app.todayEventId)
    return addEvent("Afternoon Fellowship", today, { starts: "15:00" })
  }

  it("asks if they're coming, because whoever opens last week's link is still at home", async () => {
    const id = await atThree()
    at("09:00")
    await openAttend({ event: id })
    expect(heading()).toBe("It's today at 3 PM.")
    expect(screen.getByRole("button", { name: "I'm coming" })).toBeInTheDocument()
    expect(screen.queryByRole("textbox")).toBeNull()
    // Whoever sets up the chairs is there already.
    expect(screen.getByRole("link", { name: "I'm here already" })).toHaveAttribute("href", `/attend?event=${id}&here=1`)
    cleanup()
    await openAttend({ event: id, here: "1" })
    expect(heading()).toBe("Who's checking in?")
    cleanup()
    // The same from the front page, and from the poster at the door.
    await openHome()
    expect(screen.getByRole("link", { name: "I'm coming" })).toHaveAttribute("href", `/attend?event=${id}&going=1`)
    expect(screen.queryByRole("link", { name: "I'm here" })).toBeNull()
    cleanup()
    await openAttend()
    expect(heading()).toBe("It's today at 3 PM.")
    cleanup()
    // Unless they've scanned the code at the door, or the one on the big screen.
    await openAttend({ here: "1" })
    expect(heading()).toBe("Who's checking in?")
  })

  it("is the check-in from an hour before, also on a page that was open since the morning", async () => {
    const id = await atThree()
    at("09:00")
    await openAttend({ event: id })
    at("13:59")
    await comeBack()
    expect(loadAgain).not.toHaveBeenCalled()
    at("14:00")
    await comeBack()
    expect(loadAgain).toHaveBeenCalledTimes(1)
    cleanup()
    await openAttend({ event: id })
    expect(heading()).toBe("Who's checking in?")
    cleanup()
    await openHome()
    expect(screen.getByRole("link", { name: "I'm here" })).toBeInTheDocument()
  })

  it("lets them say so, and that isn't having come", async () => {
    const id = await atThree()
    const bea = await idOf("bea.santiago@example.com")
    const say = (yes = true) => going(request("POST", { eventId: id, memberIds: [bea], going: yes }))
    const onFile = () => app.sql("select status from attendance where event_id = $1", [id])
    at("09:00")
    expect((await say()).status).toBe(200)
    expect(await onFile()).toEqual([{ status: "registered" }])
    // Also from a page that has been open since then: they're on their way, or can't make it after all.
    at("14:30")
    expect((await say(false)).status).toBe(200)
    expect(await onFile()).toEqual([])
    expect((await say()).status).toBe(200)
    expect(await onFile()).toEqual([{ status: "registered" }])
    at("09:00", addDays(today, 2))
    expect(await reply(await say(false))).toMatchObject({ status: 409, body: { code: "OVER" } })
    expect(await onFile()).toEqual([{ status: "registered" }])
  })
})

describe("somebody this phone remembers", () => {
  it("is greeted by name, with nothing to type", async () => {
    await rememberPeople([await idOf("marco.salonga@example.com")])
    await openAttend()
    expect(heading()).toBe("Hi, Marco!")
  })

  it("is shown their pass once they're in", async () => {
    await rememberPeople([await idOf("hannah.pascual@example.com")])
    await openAttend()
    expect(heading()).toBe("You're in, Hannah!")
    expect(screen.getByLabelText("Present")).toBeInTheDocument()
  })

  it("can be forgotten on a day with nothing on, too", async () => {
    await hide(app.todayEventId)
    await openAttend()
    expect(screen.queryByRole("button", { name: /Forget/ })).toBeNull()
    cleanup()
    await rememberPeople([await idOf("marco.salonga@example.com"), await idOf("kyla.evangelista@example.com")])
    await openAttend()
    expect(heading()).toBe("There's no fellowship today.")
    expect(screen.getByRole("button", { name: "Forget us on this phone" })).toBeInTheDocument()
  })

  it("isn't taken from a cookie that was changed by hand", async () => {
    const [marco, kyla] = [await idOf("marco.salonga@example.com"), await idOf("kyla.evangelista@example.com")]
    await rememberPeople([marco])
    const [, signature] = cookieValue("ctj_people")!.split(".")
    // Somebody else's id, under the signature that was made for Marco's.
    jar.set("ctj_people", `${Buffer.from(kyla).toString("base64url")}.${signature}`)
    await openAttend()
    expect(heading()).toBe("Who's checking in?")
    expect(document.body).not.toHaveTextContent(/Kyla|Marco/)
  })
})

describe("a tab left open since last night", () => {
  const tomorrow = async (clock = "09:00") => {
    at(clock, addDays(today, 1))
    await comeBack()
  }

  it("asks for the new day on the page of a coming event, and where there was nothing to check in to", async () => {
    const soon = await addEvent("Tomorrow", addDays(today, 1))
    for (const address of [{ event: soon }, { event: "00000000-0000-4000-8000-000000000000" }]) {
      await openAttend(address)
      await comeBack()
      expect(loadAgain).not.toHaveBeenCalled()
      await tomorrow()
      expect(loadAgain).toHaveBeenCalledTimes(1)
      vi.useRealTimers()
      cleanup()
      window.sessionStorage.clear()
      loadAgain.mockReset()
    }
  })

  it("waits while somebody is typing", async () => {
    at("23:58")
    await openAttend()
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "bea@exam" } })
    await tomorrow("00:02")
    expect(loadAgain).not.toHaveBeenCalled()
    // The code on the wall leads to whatever is on. By now that's something else, and nobody has touched what's in the box.
    await tomorrow("00:10")
    expect(loadAgain).toHaveBeenCalledTimes(1)
  })

  it("asks which one they're at when it was a link to last night's, and the next one is on", async () => {
    await hide(app.todayEventId)
    const watchNight = await addEvent("Watch Night", today, { starts: "22:00" })
    const newYear = await addEvent("New Year Service", addDays(today, 1), { starts: "09:00" })
    at("21:30")
    await openAttend({ event: watchNight, here: "1" })
    expect(heading()).toBe("Who's checking in?")
    await tomorrow("08:20")
    expect(loadAgain).toHaveBeenCalledTimes(1)
    cleanup()
    await openAttend({ event: watchNight, here: "1" })
    expect(heading()).toBe("Which one are you at?")
    const links = screen.getAllByRole("listitem").map((one) => within(one).getByRole("link"))
    const sure = addDays(today, 1)
    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/attend?event=${newYear}&here=1&sure=${sure}`, `/attend?event=${watchNight}&here=1&sure=${sure}`])
    expect(links[1]).toHaveTextContent(/Watch Night.*Yesterday/)
    cleanup()
    // They forgot to check in last night.
    await openAttend({ event: watchNight, here: "1", sure })
    expect(heading()).toBe("Who's checking in?")
    cleanup()
    // Whoever said it last night, when two were on, was sure about that night.
    await openAttend({ event: watchNight, here: "1", sure: today })
    expect(heading()).toBe("Which one are you at?")
    cleanup()
    // At half past midnight that's still where everybody is.
    at("00:30", addDays(today, 1))
    await openAttend({ event: watchNight })
    expect(heading()).toBe("Who's checking in?")
  })
})
