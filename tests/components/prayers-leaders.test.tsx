// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { ConsoleProvider } from "@/components/admin/console"
import { PrayersPage } from "@/components/admin/prayers/prayers"
import { PrayersToRead, setWaiting, WaitingCount } from "@/components/admin/prayers/waiting"
import { PrayerCard } from "@/components/public/pray/prayer-card"
import { Toaster } from "@/components/ui/toaster"
import type { LeaderPrayer } from "@/lib/prayer-types"

const TODAY = "2026-12-26"
type Update = LeaderPrayer["updates"][number]
const prayer = (id: string, more: Partial<LeaderPrayer> = {}): LeaderPrayer => ({
  id, kind: "ask", words: `Words of ${id}`, day: TODAY, audience: "everyone", place: "waiting", reason: null, fromLeaders: false, readBy: null, serious: false, updates: [], ...more,
})
const update = (id: string, more: Partial<Update> = {}): Update => ({ id, words: `News of ${id}`, answered: false, day: TODAY, place: "waiting", readBy: null, ...more })

interface Sent {
  method: string
  url: string
  body: Record<string, unknown>
  keepalive?: boolean
}
const server = {
  prayers: [] as LeaderPrayer[],
  sent: [] as Sent[],
  /** Answer the next save differently: a status and a body, or no answer at all. */
  instead: null as [number, unknown] | "no signal" | null,
}
const saves = (method: string) => server.sent.filter((one) => one.method === method).map((one) => one.body)

beforeEach(() => {
  Object.assign(server, { prayers: [], sent: [], instead: null })
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  Element.prototype.setPointerCapture = () => {}
  vi.stubGlobal("fetch", async (url: string, { method = "GET", body, keepalive }: RequestInit = {}) => {
    server.sent.push({ method, url, body: body ? JSON.parse(body as string) : {}, keepalive })
    const reply = (status: number, json: unknown) => new Response(JSON.stringify(json), { status })
    if (url.endsWith("/me")) return reply(200, { authenticated: true })
    if (url.endsWith("/waiting")) return reply(200, { waiting: 3, serious: false })
    if (method === "GET") return reply(200, { enabled: true, today: TODAY, prayers: server.prayers })
    const { instead } = server
    server.instead = null
    if (instead === "no signal") throw new TypeError("Failed to fetch")
    return instead ? reply(...instead) : reply(200, { ok: true, left: 0 })
  })
  window.scrollTo = vi.fn()
  window.history.replaceState(null, "", "/admin/prayers")
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  window.sessionStorage.clear()
  act(() => setWaiting({ waiting: 0, serious: false }))
})

async function open(...prayers: LeaderPrayer[]) {
  server.prayers = prayers
  const page = render(
    <ConsoleProvider leader={{ memberId: "leader", email: "core@example.com", role: "core" }}>
      <PrayersPage />
      <Toaster />
    </ConsoleProvider>,
  )
  await waitFor(() => expect(screen.queryByText("Loading the prayers")).toBeNull())
  return page
}
const press = (name: string | RegExp) => userEvent.click(screen.getByRole("button", { name }))
const pressIn = async (dialog: string, name: string) =>
  userEvent.click(within(await screen.findByRole(dialog as "dialog")).getByRole("button", { name }))
const choices = () => within(screen.getByRole("article")).getAllByRole("button").map((one) => one.textContent)
const reading = () => screen.getByRole("article").textContent

describe("to read", () => {
  it("shows one at a time, what may be serious first, and never offers that the wall first", async () => {
    await open(prayer("b", { day: "2026-12-25" }), prayer("a"), prayer("c", { serious: true }))
    expect(reading()).toContain("May be serious")
    expect(choices()).toEqual(["This sounds serious", "Put it on the wall", "Take out a name", "Keep it with the leaders", "Delete", "Leave it for later"])
    await press("Leave it for later")
    // Then whoever has waited longest.
    expect(reading()).toContain("Words of b")
    expect(choices()[0]).toBe("Put it on the wall")
  })

  it("puts it on the wall with one tap, goes on to the next, and takes it back with another", async () => {
    await open(prayer("a"), prayer("b"))
    await press("Put it on the wall")
    expect(reading()).toContain("Words of b")
    expect(document.activeElement).toHaveTextContent("Words of b")
    expect(saves("PATCH")).toEqual([{ id: "a", saw: null, reason: null, parts: [{ id: "a", was: "waiting", place: "wall" }] }])
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(saves("PATCH")[1]).toEqual({ id: "a", saw: null, reason: null, parts: [{ id: "a", was: "wall", place: "waiting" }] })
    // Heard apart. Chrome only leaves the space in when it's in one piece with the words.
    expect(screen.getByRole("button", { name: "To read 2" }).firstChild!.textContent).toBe("To read ")
  })

  it("never offers the wall for what was only for the leaders", async () => {
    await open(prayer("a", { audience: "leaders" }))
    expect(reading()).toContain("Only for the leaders")
    expect(choices()).toEqual(["Keep it with the leaders", "This sounds serious", "Delete"])
  })

  it("takes out a name, and the phone is told why the words changed", async () => {
    await open(prayer("a", { words: "For Trina's mama" }))
    await press("Take out a name")
    const box = within(await screen.findByRole("dialog")).getByRole("textbox")
    fireEvent.change(box, { target: { value: "For Trina's mama, call 0917 123 4567" } })
    await pressIn("dialog", "Put it on the wall")
    expect(screen.getByText(/Please take out the phone number/)).toBeInTheDocument()
    fireEvent.change(box, { target: { value: "For a friend's mama" } })
    await pressIn("dialog", "Put it on the wall")
    expect(saves("PATCH")).toEqual([{ id: "a", saw: null, reason: "names", parts: [{ id: "a", was: "waiting", place: "wall", words: "For a friend's mama" }] }])
    // Undo brings the words back too.
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }))
    expect(saves("PATCH")[1]).toMatchObject({ saw: "names", reason: null, parts: [{ place: "waiting", words: "For Trina's mama" }] })
  })

  it("keeps it among the leaders when all of it is about someone", async () => {
    await open(prayer("a"))
    await press("Take out a name")
    await pressIn("dialog", "It's all about them, so keep it with us")
    expect(saves("PATCH")).toMatchObject([{ reason: "names", parts: [{ place: "leaders" }] }])
  })

  it("explains what happens before one is marked as serious", async () => {
    await open(prayer("a"))
    await press("This sounds serious")
    const dialog = await screen.findByRole("dialog")
    expect(dialog).toHaveTextContent("It stays off the wall")
    expect(dialog).toHaveTextContent("nobody can know who it is")
    expect(dialog).toHaveTextContent("Tell your pastor today")
    expect(saves("PATCH")).toEqual([])
    await pressIn("dialog", "Show them where to get help")
    expect(saves("PATCH")).toMatchObject([{ reason: "help", parts: [{ place: "leaders" }] }])
    expect(await screen.findByText("Marked as serious")).toBeInTheDocument()
  })

  it("shows an update with what it belongs to, and leaves the prayer where it is", async () => {
    await open(prayer("a", { place: "wall", reason: "names", updates: [update("u1", { place: "wall" }), update("u2", { answered: true })] }))
    expect(reading()).toContain("An update toWords of a")
    expect(reading()).toContain("God answeredNews of u2")
    expect(reading()).not.toContain("News of u1")
    await press("Put it on the wall")
    // The phone was told about a name before, and that's still so.
    expect(saves("PATCH")).toEqual([{ id: "a", saw: "names", reason: "names", parts: [{ id: "u2", was: "waiting", place: "wall" }] }])
  })

  it("can't put an update on the wall when its prayer isn't there", async () => {
    await open(prayer("a", { place: "leaders", updates: [update("u1")] }))
    expect(choices()).toEqual(["Keep it with the leaders", "This sounds serious", "Delete"])
  })

  it("reads a prayer and what was added to it as one", async () => {
    await open(prayer("a", { updates: [update("u1", { words: "Please don't show this to anyone" })] }))
    expect(reading()).toContain("Then they addedPlease don't show this to anyone")
    await press("Keep it with the leaders")
    expect(saves("PATCH")).toMatchObject([{ parts: [{ id: "a", place: "leaders" }, { id: "u1", place: "leaders" }] }])
  })

  it("says what another leader did in the meantime, and shows it that way", async () => {
    await open(prayer("a"), prayer("b"))
    const now = prayer("a", { place: "leaders", reason: "help", readBy: "Bea" })
    server.instead = [409, { error: "Bea has marked this as serious.", code: "CHANGED", prayer: now }]
    await press("Put it on the wall")
    expect(await screen.findByText("Bea has marked this as serious.")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    await press("With leaders")
    expect(reading()).toContain("Serious")
  })

  it("comes back by itself when it couldn't be saved", async () => {
    await open(prayer("a"))
    server.instead = "no signal"
    await press("Put it on the wall")
    expect(await screen.findByText("Not saved")).toBeInTheDocument()
    expect(reading()).toContain("Words of a")
  })

  it("doesn't bring up others by itself, which would tell who has just been writing", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"], shouldAdvanceTime: true })
    await open(prayer("b"), prayer("c"))
    server.prayers = [prayer("a"), ...server.prayers]
    const asked = () => server.sent.filter((one) => one.method === "GET" && one.url === "/api/admin/prayers").length
    await act(async () => void (await vi.advanceTimersByTimeAsync(10 * 60_000)))
    // Nor after a delete, at a moment they know.
    await press("Delete")
    await act(async () => void (await vi.advanceTimersByTimeAsync(11_000)))
    expect(saves("DELETE")).toHaveLength(1)
    expect(asked()).toBe(1)
    expect(screen.getByRole("button", { name: "To read 1" })).toBeInTheDocument()
  })

  it("stays on the one they're reading when they come back and there are others", async () => {
    await open(prayer("b"), prayer("c"))
    expect(reading()).toContain("Words of b")
    server.prayers = [prayer("a", { day: "2026-12-20", serious: true }), ...server.prayers]
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    expect(await screen.findByRole("button", { name: "To read 3" })).toBeInTheDocument()
    expect(reading()).toContain("Words of b")
  })

  it("says so when everything has been read", async () => {
    await open(prayer("a", { place: "wall" }))
    expect(screen.getByText("Everything has been read")).toBeInTheDocument()
  })
})

describe("deleting", () => {
  const later = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
  beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true }))

  it("waits a moment, so it can be taken back", async () => {
    await open(prayer("a"), prayer("b"))
    await press("Delete")
    expect(reading()).toContain("Words of b")
    await press("Undo")
    await later(11_000)
    expect(saves("DELETE")).toEqual([])
    expect(screen.getByRole("button", { name: "To read 2" })).toBeInTheDocument()

    await press("Delete")
    await later(11_000)
    expect(saves("DELETE")).toEqual([{ prayers: ["b"], updates: [], was: "waiting" }])
  })

  it("is done when they go on to something else", async () => {
    const { unmount } = await open(prayer("a", { place: "wall", updates: [update("u1")] }), prayer("b"))
    await press("Leave it for later")
    await press("Delete")
    unmount()
    await waitFor(() => expect(saves("DELETE")).toHaveLength(1))
  })

  it.each([
    ["starts to load another page", () => window.dispatchEvent(new Event("beforeunload"))],
    ["closes the app", () => window.dispatchEvent(new Event("pagehide"))],
    [
      "is put away",
      () => {
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden")
        document.dispatchEvent(new Event("visibilitychange"))
        vi.restoreAllMocks()
      },
    ],
  ])("is done at once when the phone %s, and only once", async (_how, away) => {
    await open(prayer("a"), prayer("b"))
    await press("Delete")
    act(away)
    expect(server.sent.filter((one) => one.method === "DELETE")).toMatchObject([{ body: { prayers: ["a"] }, keepalive: true }])
    // Back from the phone's memory. There's nothing left to take back, and nothing is sent again.
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    await waitFor(() => expect(screen.queryByRole("button", { name: "Undo" })).toBeNull())
    await later(11_000)
    expect(saves("DELETE")).toHaveLength(1)
    expect(reading()).toContain("Words of b")
  })

  it("asks the list when the answer never came: it may have gone through while the phone was away", async () => {
    await open(prayer("a"), prayer("b"))
    await press("Delete")
    server.instead = "no signal"
    server.prayers = [prayer("b")]
    act(() => void window.dispatchEvent(new Event("pagehide")))
    await later(2_000)
    expect(screen.queryByText("Not deleted")).toBeNull()
    expect(screen.getByRole("button", { name: "To read 1" })).toBeInTheDocument()

    await press("Delete")
    server.instead = "no signal"
    await later(11_000)
    expect(await screen.findByText("Not deleted")).toBeInTheDocument()
    expect(reading()).toContain("Words of b")
  })

  it("clears forty at once, and leaves what may be serious for someone to read", async () => {
    const junk = Array.from({ length: 40 }, (_, i) => prayer(`junk ${i}`))
    await open(...junk, prayer("help", { serious: true }), prayer("wall", { place: "wall", updates: [update("more junk")] }))
    await press("Delete several at once")
    await press("Tick all")
    await press("Delete 41")
    await later(11_000)
    const [{ prayers, updates }] = saves("DELETE") as { prayers: string[]; updates: string[] }[]
    expect(prayers).toHaveLength(40)
    expect(prayers).not.toContain("help")
    expect(updates).toEqual(["more junk"])
  })

  it("says when some stay, because another leader has read them", async () => {
    await open(prayer("a"), prayer("b"))
    await press("Delete several at once")
    await press("Tick all")
    await press("Delete 2")
    server.instead = [200, { ok: true, left: 1 }]
    await later(11_000)
    expect(await screen.findByText("One of them stays")).toBeInTheDocument()
  })
})

describe("the colors", () => {
  it("are the wall's: white asks, cream gives thanks, ink is from the leaders", async () => {
    window.history.replaceState(null, "", "/admin/prayers?view=wall")
    const asks = prayer("asks", { place: "wall" })
    const thanks = prayer("thanks", { place: "wall", kind: "thanks" })
    const ours = prayer("ours", { place: "wall", fromLeaders: true, kind: "thanks" })
    await open(asks, thanks, ours, prayer("new", { kind: "thanks" }))
    const card = (words: string) => screen.getByText(`Words of ${words}`).closest<HTMLElement>("article")!
    const onTheWall = render(
      <>
        {[asks, thanks, ours].map((one) => (
          <PrayerCard key={one.id} prayer={{ ...one, words: `${one.id} on the wall` }} prayed={{ has: () => false, andAnswered: () => false } as never} today={TODAY} />
        ))}
      </>,
    )
    for (const [one, color] of [["asks", "bg-card"], ["thanks", "bg-secondary"], ["ours", "bg-foreground"]]) {
      expect(card(one)).toHaveClass(color)
      expect(onTheWall.getByText(`${one} on the wall`).closest("article")).toHaveClass(color)
    }
    expect(card("thanks")).toHaveTextContent("Thanking God")
    expect(card("asks")).not.toHaveTextContent("Thanking God")
    onTheWall.unmount()

    await press("To read 1")
    expect(reading()).toContain("Thanking God")
  })
})

describe("what has been read", () => {
  it("can be moved, taken down, or marked as serious later", async () => {
    await open(prayer("a", { place: "wall", readBy: "Bea" }))
    await press("On the wall")
    expect(reading()).toContain("Today, read by Bea")
    await press("Change")
    await pressIn("dialog", "Take it off the wall, and keep it with us")
    expect(saves("PATCH")).toEqual([{ id: "a", saw: null, reason: null, parts: [{ id: "a", was: "wall", place: "leaders" }] }])
    await press("With leaders")
    await press("Change")
    await pressIn("dialog", "This sounds serious")
    await pressIn("dialog", "Show them where to get help")
    expect(saves("PATCH")[1]).toMatchObject({ reason: "help", parts: [{ was: "leaders", place: "leaders" }] })
    expect(reading()).toContain("What you can do")
  })

  it("can say that it isn't serious after all, and it stays where people pray for it", async () => {
    window.history.replaceState(null, "", "/admin/prayers?view=wall")
    await open(prayer("a", { place: "wall", reason: "help", updates: [update("u1", { place: "leaders" })] }))
    expect(reading()).toContain("Only we see this one")
    await userEvent.click(screen.getAllByRole("button", { name: "Change" }).at(-1)!)
    await pressIn("dialog", "It isn't serious after all")
    expect(saves("PATCH")).toEqual([{ id: "a", saw: "help", reason: null, parts: [{ id: "a", was: "wall", place: "wall" }] }])
  })

  it("keeps what they chose for the leaders away from the wall", async () => {
    window.history.replaceState(null, "", "/admin/prayers?view=leaders")
    await open(prayer("a", { place: "leaders", audience: "leaders" }))
    await press("Change")
    const offered = within(await screen.findByRole("dialog")).getAllByRole("listitem").map((one) => one.textContent)
    expect(offered).toEqual(["This sounds serious", "Delete"])
  })

  it("has one from the leaders, on the wall at once, and its updates", async () => {
    window.history.replaceState(null, "", "/admin/prayers?view=wall")
    await open(prayer("ours", { place: "wall", fromLeaders: true }))
    await press("Write one from the leaders")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "For the retreat")
    server.instead = "no signal"
    await pressIn("dialog", "Put it on the wall")
    expect(await screen.findByText(/No signal/)).toBeInTheDocument()
    await pressIn("dialog", "Put it on the wall")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    const [first, second] = saves("POST")
    expect(second).toMatchObject({ kind: "ask", words: "For the retreat" })
    expect(second.id).toBe(first.id)

    await press("God answered")
    await userEvent.type(within(await screen.findByRole("dialog")).getByRole("textbox"), "Everyone is safe")
    await pressIn("dialog", "Put it on the wall")
    expect(saves("POST")[2]).toMatchObject({ prayerId: "ours", answered: true, words: "Everyone is safe" })
  })
})

describe("how many wait", () => {
  it("is on Home when there are any, and says when one may be serious", () => {
    const { rerender, container } = render(<PrayersToRead prayers={{ waiting: 0, serious: false }} />)
    expect(container).toBeEmptyDOMElement()
    rerender(<PrayersToRead prayers={{ waiting: 1, serious: false }} />)
    expect(screen.getByRole("link")).toHaveTextContent("1 prayer to read")
    rerender(<PrayersToRead prayers={{ waiting: 4, serious: true }} />)
    expect(screen.getByRole("link")).toHaveTextContent("4 prayers to readOne may be serious. Please read it now.")
  })

  it("is in the menu, and goes down as they're read", async () => {
    render(<WaitingCount />)
    expect(await screen.findByText("3")).toBeInTheDocument()
    await open(prayer("a"))
    const count = () => screen.queryByText("to read", { exact: false, selector: ".sr-only" })?.parentElement?.textContent
    await waitFor(() => expect(count()).toBe("1 to read"))
    await press("Put it on the wall")
    await waitFor(() => expect(count()).toBeUndefined())
  })
})
