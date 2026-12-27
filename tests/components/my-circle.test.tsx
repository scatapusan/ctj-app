// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { MyWalk } from "@/components/public/me/my-walk"
import { Toaster } from "@/components/ui/toaster"
import { ApiFailure } from "@/lib/api-client"
import type { MyCircle, MyLifeline, MyMeeting, StudyBrief } from "@/lib/api-types"

/** A Saturday. */
const TODAY = "2026-12-26"
const HANNAH = "11111111-1111-4111-8111-111111111111"
const JOSHUA = "22222222-2222-4222-8222-222222222222"
const [BEA, KYLA, FAITH, PARANG] = ["bea", "kyla", "faith", "parang"]
const lesson = (id: string, title: string, passage: string): StudyBrief => ({ id, slug: id, title, passage, series: "I am", bigIdea: null })
const VINE = lesson("the-vine", "The vine", "John 15:1-11")
const SURE = lesson("can-i-be-sure", "Can I be sure?", "1 John 5:11-13")

/** The last time they met, on file. Hannah recorded it, unless it says otherwise. */
const lastOn = (day: string, what: string | null, more: Partial<MyMeeting> = {}) => ({
  lastMet: { day, what },
  onFile: { id: `on-${day}`, day, studyId: null, title: null, what, people: [{ memberId: HANNAH, name: "You" }, { memberId: BEA, name: "Bea S." }], recordedBy: "You", ...more },
})

const parang = (over: Partial<MyLifeline> = {}): MyLifeline => ({
  id: PARANG,
  name: "Parang Lifeline",
  day: 1,
  startTime: "18:00:00",
  place: "Parang covered court",
  leads: true,
  leaders: [{ memberId: BEA, name: "Bea S." }],
  people: [{ memberId: FAITH, name: "Faith M." }, { memberId: KYLA, name: "Kyla E." }],
  study: VINE,
  ...lastOn("2026-12-14", "John 8:12"),
  ...over,
})
const hannahs = (over: Partial<MyCircle> = {}): MyCircle => ({
  discipler: "Andrea V.",
  lifelines: [parang()],
  disciples: [
    { memberId: FAITH, name: "Faith M.", minor: true, talked: null, lastMet: null, onFile: null, next: SURE },
    { memberId: KYLA, name: "Kyla E.", minor: true, talked: null, ...lastOn("2026-12-12", "Luke 15:11-24", { people: [{ memberId: KYLA, name: "Kyla E." }] }), next: SURE },
  ],
  thisWeek: VINE,
  ...over,
})

let circle: MyCircle | null
let circleFailed: boolean | undefined
/** The day the server says it is. */
let openedOn: string | undefined
let members: Record<string, Record<string, unknown>>
let found: { id: string; firstName: string }
let realPin: string
/** What the next save runs into, if anything. */
let trouble: (() => Promise<void> | void) | null
/** Hannah's talks with Kyla, as the server has them. */
let onFile: { id: string; day: string }[]

type Call = [string, { method: string; body: Record<string, unknown> }]
const sent = (method: string) =>
  (api.mock.calls as Call[]).filter(([url, options]) => url === "/api/attend/met" && options.method === method).map(([, options]) => options.body)

async function server(...[url, { method, body }]: Call) {
  if (url === "/api/attend/lookup") return { people: [{ ...found, lastInitial: "P.", state: "none", attendedAt: null, core: false }], registration: null }
  if (url === "/api/attend/pin-setup") return { needed: false, asks: [], askLeader: false }
  if (body.pin !== realPin) throw new ApiFailure("That's not your PIN. Try again.", 401)
  if (url === "/api/attend/profile") {
    if (method === "PUT") {
      members[body.memberId as string] = { ...members[body.memberId as string], ...(body.member as object) }
      const saved = members[body.memberId as string]
      await trouble?.()
      return { member: saved }
    }
    return { today: openedOn, member: members[body.memberId as string], events: [], circle: body.memberId === HANNAH ? circle : null, circleFailed }
  }
  if (url === "/api/attend/talked") {
    await trouble?.()
    const day = body.now ? TODAY : (body.day as string)
    // Taking one back leaves the others.
    onFile = onFile.filter(({ id }) => id !== body.id)
    if (method === "POST") onFile.push({ id: body.id as string, day })
    const talked = onFile.sort((a, b) => a.day.localeCompare(b.day)).at(-1) ?? null
    return { ok: true, id: body.id, day, circle: hannahs({ disciples: hannahs().disciples.map((one) => (one.memberId === KYLA ? { ...one, talked } : one)) }) }
  }
  if (url !== "/api/attend/met") throw new Error(`unexpected ${url}`)
  await trouble?.()
  if (method === "DELETE") return { ok: true, circle: hannahs() }
  const what = (body.passage as string | null) ?? null
  const day = body.day as string
  return {
    ok: true,
    circle: body.lifelineId
      ? hannahs({ lifelines: [parang({ lastMet: { day, what } })] })
      : hannahs({
          disciples: hannahs().disciples.map((one) => ((body.people as string[]).includes(one.memberId) ? { ...one, lastMet: { day, what } } : one)),
        }),
  }
}

async function findMyself() {
  await userEvent.type(await screen.findByLabelText("Email or cellphone number"), "someone@example.com")
  await userEvent.click(screen.getByRole("button", { name: "Find me" }))
}
async function typePin() {
  await userEvent.type(await screen.findByLabelText("Your PIN"), `${realPin}{Enter}`)
  await screen.findByRole("heading", { name: "Seminars", hidden: true })
}
async function openMyPage() {
  render(
    <>
      <MyWalk today={TODAY} />
      <Toaster />
    </>,
  )
  await findMyself()
  await typePin()
}
async function weMet(name: "We met" | "We met: Kyla E." | "We met: Faith M.") {
  await userEvent.click(screen.getByRole("button", { name }))
  return within(await screen.findByRole("dialog"))
}
const save = (sheet: ReturnType<typeof within>) => userEvent.click(sheet.getByRole("button", { name: "Save" }))
const sheetGone = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

beforeEach(() => {
  circle = hannahs()
  onFile = []
  circleFailed = undefined
  openedOn = undefined
  found = { id: HANNAH, firstName: "Hannah" }
  realPin = "739154"
  trouble = null
  const person = (id: string, first_name: string, last_name: string) => ({ id, first_name, last_name, email: `${first_name}@example.com`, birthdate: "2004-01-05" })
  members = { [HANNAH]: person(HANNAH, "Hannah", "Pascual"), [JOSHUA]: person(JOSHUA, "Joshua", "Magno") }
  api.mockReset().mockImplementation(server)
  window.scrollTo = () => undefined
  Element.prototype.scrollIntoView = () => undefined
  Element.prototype.setPointerCapture = () => undefined
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("my circle", () => {
  it("says when, where, with whom and what they're reading, one tap from the lesson", async () => {
    await openMyPage()
    const lifeline = within(screen.getByRole("region", { name: "Parang Lifeline" }))
    for (const text of ["Mondays", "6 PM", "Parang covered court", "You lead it with Bea S.", "In it with you: Faith M. and Kyla E.", "Last met on Dec 14, John 8:12."]) {
      expect(lifeline.getByText(text)).toBeInTheDocument()
    }
    expect(lifeline.getByRole("link", { name: /The vine/ })).toHaveAttribute("href", "/study/the-vine")
    expect(screen.getByRole("region", { name: "My discipler" })).toHaveTextContent("Andrea V. walks with you.")
  })

  it("says it's today on the day", async () => {
    circle = hannahs({ lifelines: [parang({ day: 6 })] })
    await openMyPage()
    expect(screen.getByText("Today")).toBeInTheDocument()
  })

  it("lets someone who doesn't lead see it all, and record nothing", async () => {
    const seen = { leads: false, leaders: [{ memberId: null, name: "Bea S." }], people: [{ memberId: null, name: "Kyla" }], day: null, startTime: null }
    circle = hannahs({ lifelines: [parang(seen)], disciples: [] })
    await openMyPage()
    expect(screen.getByText("Bea S. leads it.")).toBeInTheDocument()
    expect(screen.getByText("The day changes. Ask Bea S. when it meets next.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /We met|Tell the group/ })).not.toBeInTheDocument()
  })

  it("gives whoever leads one the words for its group chat, about the next time", async () => {
    const share = vi.fn()
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    const reading = "We're reading John 15:1-11: http://localhost:3000/study/the-vine"
    for (const [more, when] of [
      [{}, "Lifeline on Monday, 6 PM, at Parang covered court."],
      [{ day: 6 }, "Lifeline tonight, 6 PM, at Parang covered court."],
      // They've met already.
      [{ day: 6, lastMet: { day: TODAY, what: null } }, "Lifeline next Saturday, 6 PM, at Parang covered court."],
      [{ day: null, startTime: null, place: null }, "Lifeline this week."],
    ] as const) {
      circle = hannahs({ lifelines: [parang(more)] })
      await openMyPage()
      await userEvent.click(screen.getByRole("button", { name: "Tell the group" }))
      expect(share).toHaveBeenLastCalledWith({ title: undefined, text: `${when} ${reading}` })
      cleanup()
    }
    Reflect.deleteProperty(navigator, "share")
  })

  it("knows what day it is after a night, once the PIN has been typed again", async () => {
    const share = vi.fn()
    Object.defineProperty(navigator, "share", { value: share, configurable: true })
    // The tab is from Saturday. By now it's Monday, the day they meet.
    openedOn = "2026-12-28"
    await openMyPage()
    expect(screen.getByText("Today")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Tell the group" }))
    expect(share).toHaveBeenLastCalledWith({ title: undefined, text: expect.stringContaining("Lifeline tonight, 6 PM") })
    const sheet = await weMet("We met")
    expect(sheet.getByRole("option", { name: "Today, Monday" })).toBeInTheDocument()
    Reflect.deleteProperty(navigator, "share")
  })

  it("reminds whoever disciples a minor about parents, and never says an age", async () => {
    await openMyPage()
    const disciples = screen.getByRole("region", { name: "My disciples" })
    expect(disciples).toHaveTextContent("When you meet with Faith M. or Kyla E., make sure a parent knows, and stay where other people are around.")
    expect(disciples).not.toHaveTextContent(/under|years|\bage\b|birthday/i)
    cleanup()
    circle = hannahs({ disciples: hannahs().disciples.map((one) => ({ ...one, minor: false })) })
    await openMyPage()
    expect(screen.getByRole("region", { name: "My disciples" })).not.toHaveTextContent(/parent/)
  })

  it("tells someone without a Lifeline or a discipler how to find one", async () => {
    circle = { discipler: null, lifelines: [], disciples: [], thisWeek: VINE }
    await openMyPage()
    expect(screen.getByRole("heading", { name: "Want to join a Lifeline?" })).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/don't have|not in a/i)
  })

  it("isn't there before the update, and nothing is promised", async () => {
    circle = null
    await openMyPage()
    expect(screen.queryByText(/Lifeline\?/)).not.toBeInTheDocument()
    expect(screen.queryByText(/leader will connect/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Add: Discipleship" }))
    const sheet = within(await screen.findByRole("dialog"))
    for (const label of [/^Discipler /, /Lifeline leader/, /^Disciples/, /Lifeline members/]) expect(sheet.getByLabelText(label)).toBeInTheDocument()
    expect(sheet.queryByText(/leader will connect/)).not.toBeInTheDocument()
  })

  it("says when it couldn't be loaded, and tries again", async () => {
    circle = null
    circleFailed = true
    await openMyPage()
    expect(screen.getByText("We couldn't load your Lifeline just now.")).toBeInTheDocument()
    circle = hannahs()
    circleFailed = undefined
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByRole("region", { name: "Parang Lifeline" })).toBeInTheDocument()
    expect(screen.queryByText(/couldn't load/)).not.toBeInTheDocument()
  })
})

describe("the names someone typed before", () => {
  it("go once a leader has connected them", async () => {
    await openMyPage()
    await userEvent.click(screen.getByRole("button", { name: "Add: Discipleship" }))
    const sheet = within(await screen.findByRole("dialog"))
    expect(sheet.getByLabelText(/Ministry/)).toBeInTheDocument()
    for (const label of [/^Discipler /, /Lifeline/, /^Disciples/]) expect(sheet.queryByLabelText(label)).not.toBeInTheDocument()
  })

  it.each([
    ["nobody yet", { discipler: null, lifelines: [] }, "Who disciples you? Who leads your Lifeline? Write their names. A leader will connect you.", [/^Discipler /, /Lifeline leader/]],
    ["a discipler", { lifelines: [] }, "Who leads your Lifeline? Write their name. A leader will connect you.", [/Lifeline leader/]],
    ["a Lifeline", { discipler: null }, "Who disciples you? Write their name. A leader will connect you.", [/^Discipler /]],
    ["both", {}, "Your ministry, and who you hope to disciple.", [/Ministry/, /Hoping to disciple/]],
  ])("are only asked for while there's a box for them: %s", async (_, over, words, boxes) => {
    circle = hannahs({ disciples: [], ...over })
    await openMyPage()
    const card = screen.getByRole("region", { name: "Discipleship" })
    expect(card).toHaveTextContent(words)
    await userEvent.click(within(card).getByRole("button", { name: "Add: Discipleship" }))
    const sheet = within(await screen.findByRole("dialog"))
    for (const label of boxes) expect(sheet.getByLabelText(label)).toBeInTheDocument()
  })

  it("say what they're for until then", async () => {
    circle = { discipler: null, lifelines: [], disciples: [], thisWeek: null }
    members[HANNAH].discipler_name = "Ate Bea"
    await openMyPage()
    expect(screen.getByText("Ate Bea")).toBeInTheDocument()
    expect(screen.getByText(/A leader will connect you/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Edit: Discipleship" }))
    const sheet = within(await screen.findByRole("dialog"))
    expect(sheet.getByLabelText(/^Discipler /)).toHaveAccessibleDescription("Write their name. A leader will connect you.")
  })
})

describe("we met", () => {
  it("is two taps for someone they disciple, and one to undo", async () => {
    await openMyPage()
    await save(await weMet("We met: Kyla E."))
    await sheetGone()
    const [body] = sent("POST")
    expect(body).toEqual({
      memberId: HANNAH,
      pin: realPin,
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      day: TODAY,
      people: [KYLA],
      lifelineId: null,
      studyId: "can-i-be-sure",
      passage: "1 John 5:11-13",
    })
    expect(screen.getByText("Met today, 1 John 5:11-13")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "We met: Kyla E." })).toHaveFocus()

    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(await screen.findByText("Met on Dec 12, Luke 15:11-24")).toBeInTheDocument()
    expect(sent("DELETE")).toEqual([{ memberId: HANNAH, pin: realPin, id: body.id }])
  })

  it("wants to know who was at a Lifeline before it saves", async () => {
    await openMyPage()
    const sheet = await weMet("We met")
    // The last Monday, not the Saturday they're writing it down on.
    expect(sheet.getByLabelText("Which day?")).toHaveValue("2026-12-21")
    await save(sheet)
    expect(sheet.getByText("Tap who was there.")).toBeInTheDocument()
    expect(sent("POST")).toEqual([])

    await userEvent.click(sheet.getByLabelText("Everyone"))
    await userEvent.click(sheet.getByLabelText("Faith M."))
    expect(sheet.getByLabelText("Everyone")).not.toBeChecked()
    await userEvent.click(sheet.getByLabelText("Nothing this time"))
    await save(sheet)
    await sheetGone()
    expect(sent("POST")[0]).toMatchObject({ day: "2026-12-21", lifelineId: PARANG, people: [HANNAH, BEA, KYLA], studyId: null, passage: null })
  })

  it("takes a passage, and says so when it can't be read", async () => {
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    await userEvent.click(sheet.getByLabelText("Something else"))
    await save(sheet)
    expect(sheet.getByLabelText("Which passage?")).toHaveAccessibleDescription("Type the passage, or tap Nothing this time.")
    await userEvent.type(sheet.getByLabelText("Which passage?"), "the one about sheep")
    await save(sheet)
    expect(sheet.getByLabelText("Which passage?")).toHaveAccessibleDescription(/couldn't find that passage/)
    expect(sheet.getByLabelText("Which passage?")).toHaveFocus()
    await userEvent.clear(sheet.getByLabelText("Which passage?"))
    await userEvent.type(sheet.getByLabelText("Which passage?"), "ps 23")
    expect(sheet.getByLabelText("Which passage?")).toHaveAccessibleDescription("Psalm 23")
    await save(sheet)
    await sheetGone()
    expect(sent("POST")).toHaveLength(1)
    expect(sent("POST")[0]).toMatchObject({ studyId: null, passage: "ps 23" })
  })

  it("only asks for a passage when there are no lessons, and can do without one", async () => {
    circle = hannahs({ thisWeek: null, disciples: [{ ...hannahs().disciples[1], next: null }] })
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    expect(sheet.queryByRole("radio")).not.toBeInTheDocument()
    // It can only be Kyla, so nobody is asked who.
    expect(sheet.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(sheet.getByLabelText(/What did you read/)).toBeInTheDocument()
    await save(sheet)
    await sheetGone()
    expect(sent("POST")[0]).toMatchObject({ people: [KYLA], studyId: null, passage: "" })
  })

  it("keeps one evening of a Lifeline from being recorded twice", async () => {
    circle = hannahs({ lifelines: [parang(lastOn("2026-12-21", "John 10:7-18", { title: "The good shepherd", studyId: "the-good-shepherd", recordedBy: "Bea S." }))] })
    await openMyPage()
    const sheet = await weMet("We met")
    // Monday is on file, so it's about another day.
    expect(sheet.getByLabelText("Which day?")).toHaveValue(TODAY)
    await userEvent.selectOptions(sheet.getByLabelText("Which day?"), "2026-12-21")
    expect(sheet.getByRole("status")).toHaveTextContent("Bea S. recorded this day already.")
    for (const text of ["The good shepherd", "John 10:7-18", /^You and Bea/]) expect(sheet.getByText(text)).toBeInTheDocument()
    expect(sheet.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    expect(sheet.queryByRole("group", { name: "Who was there?" })).not.toBeInTheDocument()
    await userEvent.selectOptions(sheet.getByLabelText("Which day?"), "2026-12-22")
    expect(sheet.getByRole("status")).toBeEmptyDOMElement()
    await userEvent.click(sheet.getByLabelText("Everyone"))
    await save(sheet)
    await sheetGone()
    expect(sent("POST")).toHaveLength(1)
    expect(sent("POST")[0]).toMatchObject({ day: "2026-12-22" })
  })

  it("says first that two people met today already, and lets them say it was a second time", async () => {
    const today = lastOn(TODAY, "1 John 5:11-13", { people: [{ memberId: KYLA, name: "Kyla E." }] })
    circle = hannahs({ disciples: hannahs().disciples.map((one) => ({ ...one, ...today })) })
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    expect(sheet.getByRole("status")).toHaveTextContent("You recorded this day already.")
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("With Kyla E.")
    expect(sheet.queryByRole("button", { name: "Save" })).not.toBeInTheDocument()
    await userEvent.click(sheet.getByRole("button", { name: "We met twice that day" }))
    await save(sheet)
    await sheetGone()
    expect(sent("POST")).toHaveLength(1)
    expect(sent("POST")[0].id).not.toBe(today.onFile.id)
  })

  it("is one meeting, however often the reply gets lost", async () => {
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    trouble = () => {
      trouble = null
      throw new ApiFailure("No signal. Check your connection and try again.", 0)
    }
    await save(sheet)
    expect(await sheet.findByRole("alert")).toHaveTextContent("Not saved. No signal.")
    await save(sheet)
    await sheetGone()
    const [first, second] = sent("POST")
    expect(second).toEqual(first)
  })

  it("is put back after the page has locked itself", async () => {
    await openMyPage()
    const sheet = await weMet("We met")
    await userEvent.click(sheet.getByLabelText("Kyla E."))
    await userEvent.click(sheet.getByLabelText("Something else"))
    await userEvent.type(sheet.getByLabelText("Which passage?"), "Psalm 23")

    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(Date.now() + 16 * 60_000)
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    expect(await screen.findByText(/We locked your page/)).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/Kyla|Psalm/)
    await typePin()

    const after = within(await screen.findByRole("dialog", { name: "We met" }))
    expect(after.getByLabelText("Kyla E.")).toBeChecked()
    expect(after.getByLabelText("Faith M.")).not.toBeChecked()
    expect(after.getByLabelText("Which passage?")).toHaveValue("Psalm 23")
    await save(after)
    await sheetGone()
    expect(sent("POST")[0]).toMatchObject({ people: [HANNAH, KYLA], passage: "Psalm 23" })
    // Not before: a clock that's put back locks the page as well.
    vi.useRealTimers()
  })

  it("asks for the PIN again when it was changed elsewhere, and then saves", async () => {
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    realPin = "95173"
    await save(sheet)
    await userEvent.type(await screen.findByLabelText("Your PIN"), "95173{Enter}")
    await sheetGone()
    expect(sent("POST").at(-1)).toMatchObject({ pin: "95173", people: [KYLA] })
  })
})

describe("we talked", () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T10:00:00+08:00`) }))
  const talks = () => (api.mock.calls as Call[]).filter(([url]) => url === "/api/attend/talked").map(([, { method, body }]) => [method, body])
  const weTalked = async () => {
    await userEvent.click(screen.getByRole("button", { name: "We talked: Kyla E." }))
    return within(await screen.findByRole("dialog", { name: "When did you talk with Kyla E.?" }))
  }

  it("keeps the day and nothing else, and can be undone", async () => {
    await openMyPage()
    const sheet = await weTalked()
    expect(sheet.queryByRole("textbox")).toBeNull()
    await userEvent.click(sheet.getByRole("button", { name: "Yesterday" }))
    await sheetGone()
    expect(await screen.findByText("Talked yesterday")).toBeInTheDocument()
    expect(talks()).toEqual([["POST", { memberId: HANNAH, pin: realPin, id: expect.stringMatching(/^[0-9a-f-]{36}$/), personId: KYLA, day: "2026-12-25", now: false }]])
    expect(screen.getByRole("button", { name: "We talked: Kyla E." })).toHaveFocus()

    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await waitFor(() => expect(screen.queryByText("Talked yesterday")).toBeNull())
    const [[, saved], [method, undone]] = talks() as [string, Record<string, unknown>][]
    expect([method, undone.id]).toEqual(["DELETE", saved.id])
  })

  it("says so when it wasn't saved, and a second try is the same talk", async () => {
    await openMyPage()
    trouble = () => {
      throw new ApiFailure("No signal. Try again in a moment.", 0)
    }
    const sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    expect(await sheet.findByRole("alert")).toHaveTextContent("Not saved. No signal. Try again in a moment.")
    trouble = null
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    await sheetGone()
    expect(screen.getByText("Talked today")).toBeInTheDocument()
    const [first, second] = talks() as [string, Record<string, unknown>][]
    expect(second[1].id).toBe(first[1].id)
  })

  it("is the day they tapped last, also when an earlier one got through without an answer", async () => {
    await openMyPage()
    trouble = () => {
      throw new ApiFailure("No signal. Try again in a moment.", 0)
    }
    const sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    await sheet.findByRole("alert")
    trouble = null
    await userEvent.click(sheet.getByRole("button", { name: "Yesterday" }))
    await sheetGone()
    const [today, yesterday, takenBack] = talks() as [string, Record<string, unknown>][]
    expect([today[0], yesterday[0], takenBack[0]]).toEqual(["POST", "POST", "DELETE"])
    // Two talks, not one that has changed its day: the server would have kept the first.
    expect(yesterday[1].id).not.toBe(today[1].id)
    expect(takenBack[1].id).toBe(today[1].id)
    expect(screen.getByText("Talked yesterday")).toBeInTheDocument()
  })

  it("is also the last day they tapped when they had closed it in between, and says so when that fails", async () => {
    await openMyPage()
    trouble = () => {
      throw new ApiFailure("No signal. Try again in a moment.", 0)
    }
    let sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    await sheet.findByRole("alert")
    await userEvent.click(sheet.getByRole("button", { name: "Close" }))
    await sheetGone()
    // The next one gets through, and then the signal is gone again.
    let gone = false
    trouble = () => {
      if (gone) throw new ApiFailure("No signal. Try again in a moment.", 0)
      gone = true
    }
    sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Yesterday" }))
    expect(await screen.findByText("It may say today as well")).toBeInTheDocument()
    trouble = null
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(talks()).toHaveLength(4))
    const [today, , first, second] = talks() as [string, Record<string, unknown>][]
    expect([first, second].map(([method, { id }]) => [method, id])).toEqual(Array(2).fill(["DELETE", today[1].id]))
    expect(screen.getByText("Talked yesterday")).toBeInTheDocument()
  })

  it("is taken back only once it has arrived, when they say another day while it's on its way", async () => {
    await openMyPage()
    let through = () => {}
    trouble = () => {
      trouble = null
      return new Promise<void>((resolve) => (through = resolve))
    }
    let sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    await userEvent.click(sheet.getByRole("button", { name: "Close" }))
    await sheetGone()
    sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Yesterday" }))
    await sheetGone()
    // The server would say there's nothing to take back, and then put it on file.
    expect(talks().map(([method]) => method)).toEqual(["POST", "POST"])
    await act(async () => through())
    await waitFor(() => expect(talks().map(([method]) => method)).toEqual(["POST", "POST", "DELETE"]))
    const [today, , takenBack] = talks() as [string, Record<string, unknown>][]
    expect(takenBack[1].id).toBe(today[1].id)
    expect(screen.queryByText(/wasn't saved/)).toBeNull()
    expect(screen.getByText("Talked yesterday")).toBeInTheDocument()
    // The first answer has come by now. It isn't about anything that's on file.
    expect(screen.queryByText(/You talked with .* today/)).toBeNull()
  })

  it("is on file when it's tapped again while the Undo is still on its way", async () => {
    await openMyPage()
    await userEvent.click((await weTalked()).getByRole("button", { name: "Today" }))
    await sheetGone()
    let through = () => {}
    trouble = () => new Promise<void>((resolve) => (through = resolve))
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    // They did talk after all.
    const sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    expect(talks().map(([method]) => method)).toEqual(["POST", "DELETE"])
    trouble = null
    await act(async () => through())
    await sheetGone()
    const [first, , again] = talks() as [string, Record<string, unknown>][]
    expect(talks().map(([method]) => method)).toEqual(["POST", "DELETE", "POST"])
    expect(again[1].id).not.toBe(first[1].id)
    expect(screen.getByText("Talked today")).toBeInTheDocument()
  })

  it("can't take away what was on file from before", async () => {
    await openMyPage()
    api.mockImplementation(async (...call: Call) => (call[0] === "/api/attend/talked" ? { ...((await server(...call)) as object), id: "from-this-morning" } : server(...call)))
    await userEvent.click((await weTalked()).getByRole("button", { name: "Today" }))
    await sheetGone()
    expect(await screen.findByText("That was on file already.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("stays open while it's being saved, so nobody taps it a second time to be sure", async () => {
    await openMyPage()
    let through = () => {}
    trouble = () => new Promise<void>((resolve) => (through = resolve))
    const sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Today" }))
    expect(sheet.getByRole("button", { name: "Saving" })).toHaveAttribute("aria-busy", "true")
    await userEvent.click(sheet.getByRole("button", { name: "Saving" }))
    await userEvent.click(sheet.getByRole("button", { name: "Yesterday" }))
    act(() => through())
    await sheetGone()
    expect(talks()).toHaveLength(1)
  })

  it("can still be removed after the message has gone, and put back", async () => {
    circle = hannahs({ disciples: hannahs().disciples.map((one) => (one.memberId === KYLA ? { ...one, talked: { id: "a-talk", day: "2026-12-25" } } : one)) })
    await openMyPage()
    const sheet = await weTalked()
    expect(sheet.getByText(/^You talked/)).toHaveTextContent("You talked yesterday.")
    await userEvent.click(sheet.getByRole("button", { name: "This didn't happen, remove it" }))
    await sheetGone()
    await waitFor(() => expect(screen.queryByText("Talked yesterday")).toBeNull())
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(await screen.findByText("Talked yesterday")).toBeInTheDocument()
    expect(talks()).toMatchObject([["DELETE", { id: "a-talk" }], ["POST", { id: "a-talk", personId: KYLA, day: "2026-12-25" }]])
  })

  // The old PIN, tried again and again, would lock them out on their other phone too.
  it("says what's wrong with a day that can't be, because an iPhone offers those too", async () => {
    await openMyPage()
    const sheet = await weTalked()
    await userEvent.click(sheet.getByRole("button", { name: "Another day" }))
    const [day, save] = [sheet.getByLabelText("Which day?"), sheet.getByRole("button", { name: "Save" })]
    await userEvent.click(save)
    expect(sheet.getByRole("alert")).toHaveTextContent("Pick a day first.")
    for (const [picked, wrong] of [["2026-10-20", "Pick a day in the last two months."], ["2026-12-30", "That day hasn't come yet."]]) {
      fireEvent.change(day, { target: { value: picked } })
      expect(sheet.queryByRole("alert")).not.toBeInTheDocument()
      await userEvent.click(save)
      expect(sheet.getByRole("alert")).toHaveTextContent(wrong)
    }
    expect(talks()).toEqual([])
    fireEvent.change(day, { target: { value: "2026-11-05" } })
    await userEvent.click(save)
    await sheetGone()
    expect(talks()).toMatchObject([["POST", { day: "2026-11-05", now: false }]])
  })

  it("goes by the day it is now, on a page that's been open since before midnight", async () => {
    vi.setSystemTime(new Date(`${TODAY}T23:58:00+08:00`))
    await openMyPage()
    vi.setSystemTime(new Date("2026-12-27T00:01:00+08:00"))
    await userEvent.click((await weTalked()).getByRole("button", { name: "Yesterday" }))
    await sheetGone()
    expect(talks()).toMatchObject([["POST", { day: "2026-12-26", now: false }]])
    expect(screen.getByText("You talked with Kyla E. yesterday")).toBeInTheDocument()
  })

  it("asks for the new PIN when it was changed elsewhere, to save and to undo", async () => {
    await openMyPage()
    realPin = "95173"
    await userEvent.click((await weTalked()).getByRole("button", { name: "Today" }))
    await userEvent.type(await screen.findByLabelText("Your PIN"), "95173{Enter}")
    expect(await screen.findByText("Talked today")).toBeInTheDocument()
    expect(talks().at(-1)).toMatchObject(["POST", { pin: "95173", now: true }])

    realPin = "62840"
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    const again = within(await screen.findByRole("dialog", { name: "Your PIN again, please" }))
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull()
    await userEvent.type(again.getByLabelText("Your PIN"), "62840{Enter}")
    await waitFor(() => expect(screen.queryByText("Talked today")).toBeNull())
    expect(talks().at(-1)).toMatchObject(["DELETE", { pin: "62840" }])
  })
})

describe("putting a Lifeline's last time right", () => {
  const byBea = lastOn("2026-12-21", "John 10:7-18", { title: "The good shepherd", studyId: "the-good-shepherd", recordedBy: "Bea S.", people: [{ memberId: BEA, name: "Bea S." }, { memberId: "dodong", name: "Dodong S." }] })
  const change = async () => {
    await userEvent.click(screen.getByRole("button", { name: "Change who was there" }))
    return within(await screen.findByRole("dialog", { name: "Change this meeting" }))
  }
  const ticked = (sheet: ReturnType<typeof within>) => sheet.getAllByRole("checkbox", { checked: true }).map((box: HTMLElement) => box.closest("label")!.textContent)

  it("opens what's on file with its ticks, says who recorded it, and keeps what they read", async () => {
    circle = hannahs({ lifelines: [parang(byBea)] })
    await openMyPage()
    const sheet = await change()
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Parang Lifeline. Bea S. recorded this.")
    expect(sheet.getByLabelText("Which day?")).toHaveValue("2026-12-21")
    // Dodong was visiting. He stays on that evening's list.
    expect(ticked(sheet)).toEqual(["Bea S.", "Dodong S."])
    expect(sheet.getByRole("radio", { name: /The good shepherd/ })).toBeChecked()
    await userEvent.click(sheet.getByLabelText("You"))
    await userEvent.click(sheet.getByLabelText("Kyla E."))
    await save(sheet)
    await sheetGone()
    const was = { id: byBea.onFile.id, day: "2026-12-21", people: [BEA, "dodong"], lifelineId: PARANG, studyId: "the-good-shepherd", passage: "John 10:7-18" }
    const now = { ...was, people: [HANNAH, BEA, KYLA, "dodong"] }
    // With what it was, so that whatever Bea has changed since stays.
    expect(sent("POST")).toEqual([{ memberId: HANNAH, pin: realPin, ...now, was }])
    expect(screen.getByRole("button", { name: "Change who was there" })).toHaveFocus()

    // Undo puts back what Bea had recorded. It doesn't take her evening away.
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    await waitFor(() => expect(sent("POST")).toHaveLength(2))
    expect(sent("POST")[1]).toEqual({ memberId: HANNAH, pin: realPin, ...was, was: now })
    expect(sent("DELETE")).toEqual([])
  })

  it("is the first thing offered on the day itself, once it's on file", async () => {
    circle = hannahs({ lifelines: [parang({ day: 6, ...lastOn(TODAY, null) })] })
    await openMyPage()
    expect(screen.queryByRole("button", { name: "We met" })).not.toBeInTheDocument()
    const sheet = await change()
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Parang Lifeline")
    expect(sheet.getByRole("radio", { name: "Nothing this time" })).toBeChecked()
  })

  it("leaves room for an evening somebody forgot, once today is on file", async () => {
    circle = hannahs({ lifelines: [parang({ day: 6, ...lastOn(TODAY, null) })] })
    await openMyPage()
    await userEvent.click(screen.getByRole("button", { name: "Record another day" }))
    const sheet = within(await screen.findByRole("dialog", { name: "We met" }))
    expect(sheet.getByLabelText("Which day?")).toHaveValue("2026-12-19")
    await userEvent.click(sheet.getByLabelText("Kyla E."))
    await save(sheet)
    await sheetGone()
    expect(sent("POST")).toMatchObject([{ day: "2026-12-19", people: [HANNAH, KYLA] }])
    expect(sent("POST")[0].was).toBeUndefined()
  })

  it("can take it off when it never happened, and put it back", async () => {
    circle = hannahs({ lifelines: [parang(byBea)] })
    await openMyPage()
    await userEvent.click((await change()).getByRole("button", { name: /This didn't happen/ }))
    await sheetGone()
    expect(await screen.findByText("Meeting removed")).toBeInTheDocument()
    expect(sent("DELETE")).toEqual([{ memberId: HANNAH, pin: realPin, id: byBea.onFile.id }])
    await userEvent.click(screen.getByRole("button", { name: "Undo" }))
    await waitFor(() => expect(sent("POST")).toMatchObject([{ id: byBea.onFile.id, day: "2026-12-21", people: [BEA, "dodong"], lifelineId: PARANG }]))
  })

  it("happens when somebody else was quicker: theirs comes up, with everyone who was ticked here too", async () => {
    await openMyPage()
    const sheet = await weMet("We met")
    await userEvent.click(sheet.getByLabelText("Kyla E."))
    trouble = () => {
      trouble = null
      throw new ApiFailure("Someone already recorded that day for this Lifeline.", 409, "ON_FILE", { meeting: byBea.onFile })
    }
    await save(sheet)
    expect(await sheet.findByRole("alert")).toHaveTextContent("Not saved yet. Bea S. recorded this day already.")
    expect(ticked(sheet)).toEqual(["You", "Bea S.", "Kyla E.", "Dodong S."])
    await save(sheet)
    await sheetGone()
    expect(sent("POST")[1]).toMatchObject({ id: byBea.onFile.id, people: [HANNAH, BEA, KYLA, "dodong"], studyId: "the-good-shepherd" })
  })

  it("leaves someone out who only opened it: a tick nobody made isn't added to what's on file", async () => {
    circle = hannahs({ lifelines: [parang(byBea)] })
    await openMyPage()
    const sheet = await weMet("We met")
    expect(ticked(sheet)).toEqual(["You"])
    await userEvent.selectOptions(sheet.getByLabelText("Which day?"), "2026-12-21")
    await userEvent.click(sheet.getByRole("button", { name: "Change who was there" }))
    expect(ticked(sheet)).toEqual(["Bea S.", "Dodong S."])
  })
})

describe("a reply that comes late", () => {
  /** Saving takes until this is called. */
  let answer: (failure?: ApiFailure) => void
  const slowly = () => {
    trouble = () =>
      new Promise<void>((resolve, reject) => {
        answer = (failure) => (failure ? reject(failure) : resolve())
      })
  }

  it("doesn't go back a second time when they've already closed the sheet", async () => {
    await openMyPage()
    slowly()
    await save(await weMet("We met: Kyla E."))
    window.history.back()
    await sheetGone()
    const back = vi.spyOn(window.history, "back")
    await act(async () => answer())
    expect(await screen.findByText("Met today, 1 John 5:11-13")).toBeInTheDocument()
    expect(back).not.toHaveBeenCalled()
    back.mockRestore()
  })

  it("is never silent about a meeting that wasn't saved", async () => {
    await openMyPage()
    slowly()
    await save(await weMet("We met: Kyla E."))
    window.history.back()
    await sheetGone()
    await act(async () => answer(new ApiFailure("No signal. Check your connection and try again.", 0)))
    expect(await screen.findByText("That meeting wasn't saved")).toBeInTheDocument()
  })

  it("never puts one person's details on the page of whoever opened theirs next", async () => {
    await openMyPage()
    slowly()
    await userEvent.click(screen.getByRole("button", { name: "Edit: Contact" }))
    const contact = within(await screen.findByRole("dialog"))
    await userEvent.type(contact.getByLabelText(/Address/), "50 Sampaguita St.")
    await save(contact)
    window.history.back()
    await sheetGone()
    await userEvent.click(screen.getByRole("button", { name: "Lock" }))

    found = { id: JOSHUA, firstName: "Joshua" }
    await findMyself()
    await typePin()
    await act(async () => answer())
    expect(await screen.findByText("Saved")).toBeInTheDocument()
    expect(document.body).toHaveTextContent("Magno")
    expect(document.body).not.toHaveTextContent(/Pascual|Sampaguita/)
  })
})
