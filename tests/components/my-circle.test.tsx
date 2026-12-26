// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const { api } = vi.hoisted(() => ({ api: vi.fn() }))
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { MyWalk } from "@/components/public/me/my-walk"
import { Toaster } from "@/components/ui/toaster"
import { ApiFailure } from "@/lib/api-client"
import type { MyCircle, MyLifeline, StudyBrief } from "@/lib/api-types"

/** A Saturday. */
const TODAY = "2026-12-26"
const HANNAH = "11111111-1111-4111-8111-111111111111"
const JOSHUA = "22222222-2222-4222-8222-222222222222"
const [BEA, KYLA, FAITH, PARANG] = ["bea", "kyla", "faith", "parang"]
const lesson = (id: string, title: string, passage: string): StudyBrief => ({ id, slug: id, title, passage, series: "I am", bigIdea: null })
const VINE = lesson("the-vine", "The vine", "John 15:1-11")
const SURE = lesson("can-i-be-sure", "Can I be sure?", "1 John 5:11-13")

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
  lastMet: { day: "2026-12-14", what: "John 8:12" },
  ...over,
})
const hannahs = (over: Partial<MyCircle> = {}): MyCircle => ({
  discipler: "Andrea V.",
  lifelines: [parang()],
  disciples: [
    { memberId: FAITH, name: "Faith M.", minor: true, lastMet: null, next: SURE },
    { memberId: KYLA, name: "Kyla E.", minor: true, lastMet: { day: "2026-12-12", what: "Luke 15:11-24" }, next: SURE },
  ],
  thisWeek: VINE,
  ...over,
})

let circle: MyCircle | null
let circleFailed: boolean | undefined
let members: Record<string, Record<string, unknown>>
let found: { id: string; firstName: string }
let realPin: string
/** What the next save runs into, if anything. */
let trouble: (() => Promise<void> | void) | null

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
    return { member: members[body.memberId as string], events: [], circle: body.memberId === HANNAH ? circle : null, circleFailed }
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
  circleFailed = undefined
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
    circle = hannahs({ lifelines: [parang({ lastMet: { day: "2026-12-21", what: null } })] })
    await openMyPage()
    const sheet = await weMet("We met")
    expect(sheet.getByRole("status")).toHaveTextContent("This day is already recorded.")
    await userEvent.click(sheet.getByLabelText("Everyone"))
    await save(sheet)
    expect(sheet.getByLabelText("Which day?")).toHaveAccessibleDescription("This day is already recorded. Pick another one.")
    expect(sheet.getByLabelText("Which day?")).toHaveFocus()
    expect(sent("POST")).toEqual([])
    await userEvent.selectOptions(sheet.getByLabelText("Which day?"), "2026-12-22")
    expect(sheet.getByRole("status")).toBeEmptyDOMElement()
    await save(sheet)
    await sheetGone()
    expect(sent("POST")[0]).toMatchObject({ day: "2026-12-22" })
  })

  it("only points it out for two people, who may well meet twice in a day", async () => {
    circle = hannahs({ disciples: hannahs().disciples.map((one) => ({ ...one, lastMet: { day: TODAY, what: null } })) })
    await openMyPage()
    const sheet = await weMet("We met: Kyla E.")
    expect(sheet.getByRole("status")).toHaveTextContent("This day is already recorded. Saving adds another one.")
    await save(sheet)
    await sheetGone()
    expect(sent("POST")).toHaveLength(1)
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
    vi.useRealTimers()

    const after = within(await screen.findByRole("dialog", { name: "We met" }))
    expect(after.getByLabelText("Kyla E.")).toBeChecked()
    expect(after.getByLabelText("Faith M.")).not.toBeChecked()
    expect(after.getByLabelText("Which passage?")).toHaveValue("Psalm 23")
    await save(after)
    await sheetGone()
    expect(sent("POST")[0]).toMatchObject({ people: [HANNAH, KYLA], passage: "Psalm 23" })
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
