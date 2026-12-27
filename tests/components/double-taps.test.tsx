// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useState } from "react"
import { renderToString } from "react-dom/server"
import { CheckIn } from "@/components/public/check-in/check-in"
import { PickEvent } from "@/components/public/check-in/pick-event"
import { Going } from "@/components/public/going"
import { SteadyTaps } from "@/components/ui/steady-taps"
import { api } from "@/lib/api-client"
import type { KnownPerson, PassInfo } from "@/lib/api-types"
import type { PublicEvent } from "@/lib/public-events"

/**
 * People tap again when nothing seems to happen. By then there may be a new
 * question under their thumb, and "Yes, I'm here" under a name they haven't read
 * marks somebody else as present. Two things stop that: a second tap in the same
 * place right after the first doesn't count, and neither does one on a question
 * that has only just appeared.
 */

vi.mock("@/lib/api-client", async (original) => ({ ...(await original<typeof import("@/lib/api-client")>()), api: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const call = vi.mocked(api)
const sent = (url: string) => call.mock.calls.filter(([to]) => to === url)

const event: PublicEvent = { id: "e1", name: "Christmas Fellowship", day: "2026-12-25", startTime: null, location: null, mode: "checkin", window: "open", study: null }
const sofia: KnownPerson = { id: "sofia", firstName: "Sofia", lastInitial: "M.", state: "none", attendedAt: null, arrival: null }
const pass: PassInfo = { memberId: "sofia", firstName: "Sofia", lastInitial: "M.", attendedAt: "2026-12-25T07:12:00Z", already: false, arrival: 7, group: "youth", firstTime: false }

/** Milliseconds since the page opened, for everything that asks. */
let clock = 0
const wait = (ms: number) => {
  clock += ms
}
const THUMB = { clientX: 180, clientY: 390 }
const tap = (element: Element, place = THUMB) => fireEvent.click(element, { ...place, detail: 1 })
const button = (name: string | RegExp) => screen.getByRole("button", { name })

/** The next request is answered only when the test says so. */
function replyLater() {
  let answer: (value: unknown) => void = () => {}
  call.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
  return (value: unknown) => act(async () => answer(value))
}

beforeEach(() => {
  clock = 10_000
  call.mockReset()
  vi.spyOn(performance, "now").mockImplementation(() => clock)
  vi.spyOn(Event.prototype, "timeStamp", "get").mockImplementation(() => clock)
  window.scrollTo = vi.fn()
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("a second tap on \"Not this one?\"", () => {
  it("doesn't choose the event that's under it by then", () => {
    const events = [event, { ...event, id: "e2", name: "Worship Night" }]
    function Page() {
      const [isList, setIsList] = useState(false)
      return isList ? <PickEvent events={events} today={event.day} isNew={false} here /> : <button onClick={() => setIsList(true)}>Not this one?</button>
    }
    const went: string[] = []
    const follow = (click: MouseEvent) => {
      if (!click.defaultPrevented) went.push((click.target as Element).closest("a")!.getAttribute("href")!)
      click.preventDefault()
    }
    render(<Page />)
    tap(button("Not this one?"))
    window.addEventListener("click", follow)
    const [first] = screen.getAllByRole("link")
    wait(300)
    tap(first)
    expect(went).toEqual([])
    wait(300)
    tap(first)
    expect(went).toEqual(["/attend?event=e1&here=1&sure=2026-12-25"])
    window.removeEventListener("click", follow)
  })
})

describe("quick taps in different places", () => {
  it("all count: both boxes at the end of the card, one right after the other", async () => {
    window.sessionStorage.clear()
    render(<CheckIn event={event} today={event.day} remembered={[]} passes={[]} next={null} leaderPhone={false} isNew askInviter={false} />)
    fireEvent.change(screen.getByLabelText("Day"), { target: { value: "2" } })
    fireEvent.change(screen.getByLabelText("Month"), { target: { value: "3" } })
    fireEvent.change(screen.getByLabelText("Year"), { target: { value: "2012" } })
    const okay = screen.getByRole("checkbox", { name: /okay for CTJCC Marikina/ })
    const parent = screen.getByRole("checkbox", { name: /My parent or guardian knows/ })
    tap(okay, { clientX: 40, clientY: 300 })
    wait(200)
    tap(parent, { clientX: 40, clientY: 400 })
    expect(okay).toBeChecked()
    expect(parent).toBeChecked()
  })
})

describe("tapping Find me twice", () => {
  const open = () => {
    render(<CheckIn event={event} today={event.day} remembered={[]} passes={[]} next={null} leaderPhone={false} isNew={false} askInviter={false} />)
    fireEvent.change(screen.getByLabelText("Email or cellphone number"), { target: { value: "0917 555 0544" } })
  }
  const found = { people: [{ ...sofia, core: false }], registration: null }

  it("doesn't check in whoever the number belongs to", async () => {
    open()
    const reply = replyLater()
    tap(button("Find me"))
    wait(100)
    await reply(found)
    wait(550)
    tap(button("Yes, I'm here"))
    expect(sent("/api/attend/check-in")).toHaveLength(0)
    expect(screen.getByRole("heading", { name: "Is this you?" })).toBeInTheDocument()
  })

  it("doesn't either when the reply was slow and lands just before the second tap", async () => {
    open()
    const reply = replyLater()
    tap(button("Find me"))
    wait(1900)
    await reply(found)
    wait(400)
    tap(button("Yes, I'm here"))
    expect(sent("/api/attend/check-in")).toHaveLength(0)
    // Nor does it take them back a step.
    tap(button("That's not me"), { clientX: 180, clientY: 480 })
    expect(screen.getByRole("heading", { name: "Is this you?" })).toBeInTheDocument()
  })

  it("is nothing somebody who reads first ever notices", async () => {
    open()
    call.mockResolvedValueOnce(found)
    tap(button("Find me"))
    await screen.findByRole("heading", { name: "Is this you?" })
    wait(800)
    // The very same spot.
    const checkedIn = replyLater()
    tap(button("Yes, I'm here"))
    expect(sent("/api/attend/check-in")).toHaveLength(1)
    await checkedIn({ passes: [pass] })
    expect(screen.getByLabelText("Present")).toBeInTheDocument()

    // And the question after that can't be answered by accident, only on purpose.
    wait(300)
    tap(button("Yes"))
    expect(sent("/api/attend/remember")).toHaveLength(0)
    wait(900)
    call.mockResolvedValueOnce({ ok: true })
    tap(button("Yes"))
    expect(await screen.findByText("Done. Next time it's just one tap.")).toBeInTheDocument()
  })
})

describe("tapping I'm here twice on the front page, on a phone that remembers someone", () => {
  const greeting = (
    <CheckIn event={event} today={event.day} remembered={[sofia]} passes={[]} next={null} leaderPhone={false} isNew={false} askInviter={false} />
  )

  it("doesn't make the phone forget them, which is the button under the thumb there", () => {
    render(greeting)
    wait(250)
    tap(button("Forget me on this phone"))
    expect(call).not.toHaveBeenCalled()
    expect(screen.getByRole("heading", { name: "Hi, Sofia!" })).toBeInTheDocument()
    wait(900)
    call.mockResolvedValueOnce({ ok: true })
    tap(button("Forget me on this phone"))
    expect(call).toHaveBeenCalledWith("/api/attend/remember?memberId=sofia", { method: "DELETE" })
  })

  it("holds nobody up who opened the page directly and has been looking at it while it woke up", () => {
    const container = document.body.appendChild(document.createElement("div"))
    container.innerHTML = renderToString(greeting)
    expect(button("Yes, I'm here")).toBeDisabled()
    render(greeting, { container, hydrate: true })
    void replyLater()
    tap(button("Yes, I'm here"))
    expect(sent("/api/attend/check-in")).toHaveLength(1)
  })
})

const upcoming: PublicEvent = { ...event, name: "New Year Fellowship", day: "2027-01-24", window: "upcoming" }

describe("tapping I'm coming twice", () => {
  it("doesn't close the sheet it opened, when the second tap lands beside it", async () => {
    render(<Going event={upcoming} today={event.day} poster={<p>the event</p>} howMany={null} remembered={[]} leaderPhone={false} />)
    /** What a finger beside the sheet does, and the moment Radix takes to think about it. */
    const tapBeside = async () => {
      const dark = document.querySelector(".scrim-in")!
      fireEvent.pointerDown(dark, { pointerType: "touch", button: 0 })
      tap(dark)
      await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
    }
    tap(button("I'm coming"))
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)))
    wait(600)
    await tapBeside()
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    // Later it's how you put a sheet away.
    wait(1000)
    await tapBeside()
    expect(screen.queryByRole("dialog")).toBeNull()
  })
})

describe("tapping Yes, I'm coming twice", () => {

  async function sayYes(reply: () => void) {
    render(
      <SteadyTaps>
        <Going event={upcoming} today={event.day} poster={<p>the event</p>} howMany={null} remembered={[]} leaderPhone={false} ask />
      </SteadyTaps>,
    )
    fireEvent.change(screen.getByLabelText("Email or cellphone number"), { target: { value: "sofia@example.com" } })
    call.mockResolvedValueOnce({ people: [{ ...sofia, core: false }], registration: null })
    tap(button("Find me"))
    const yes = await screen.findByRole("button", { name: "Yes, I'm coming" })
    // Too soon to have read the name.
    wait(300)
    tap(yes)
    expect(sent("/api/attend/going")).toHaveLength(0)
    wait(900)
    reply()
    tap(yes)
    expect(sent("/api/attend/going")).toHaveLength(1)
  }

  it.each([
    ["at once", 150, 200],
    ["just as a slow reply lands", 850, 100],
  ])("%s, doesn't take it back", async (_, replyAfter, then) => {
    let answer: ReturnType<typeof replyLater> = async () => {}
    await sayYes(() => (answer = replyLater()))
    wait(replyAfter)
    await answer({ ok: true })
    // What's under the thumb now.
    const cancel = await screen.findByRole("button", { name: "I can't make it after all" })
    wait(then)
    tap(cancel)
    expect(sent("/api/attend/going")).toHaveLength(1)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("See you on Sunday, Jan 24!")

    // Meant this time.
    wait(1500)
    call.mockResolvedValueOnce({ ok: true })
    tap(cancel)
    await waitFor(() => expect(sent("/api/attend/going")).toHaveLength(2))
    expect(sent("/api/attend/going")[1][1]!.body).toMatchObject({ going: false })
  })

  it("covers the sheet too, though it isn't inside the page", async () => {
    await sayYes(() => call.mockResolvedValueOnce({ ok: true }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    wait(200)
    tap(button("Someone else is coming too"))
    expect(screen.queryByRole("dialog")).toBeNull()
    wait(1000)
    tap(button("Someone else is coming too"))
    expect(within(screen.getByRole("dialog")).getByRole("heading", { name: "Who's coming?" })).toBeInTheDocument()
  })
})
