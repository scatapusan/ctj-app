// @vitest-environment jsdom
import { useState } from "react"
import { flushSync } from "react-dom"
import { act, cleanup, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/** What the browser does when the page is loaded again. */
let reload: () => void
import { FreshDay } from "@/components/public/check-in/fresh-day"
import { manilaDay } from "@/lib/manila"

/**
 * A page that stays open, on a phone whose clock may be off. The server's is
 * right, and it makes a new page whenever it's asked.
 */
const MINUTE = 60_000
const at = (when: string) => Date.parse(`${when.replace(" ", "T")}:00+08:00`)
const DOORS = at("2026-12-27 09:00")

/** Minutes that this phone is fast. */
let off: number
let signal: boolean
/** Something that happens between a request and its answer. */
let meanwhile: (url: string) => unknown
/** Whatever went to the server, and when: 'time' or 'page'. */
let asked: { what: "time" | "page"; at: number }[]
const serverNow = () => Date.now() - off * MINUTE
const note = (what: "time" | "page") => void asked.push({ what, at: serverNow() })

const make = () => ({ day: manilaDay(serverNow()), now: serverNow(), until: serverNow() < DOORS ? DOORS : null })
function Page({ children }: { children?: React.ReactNode }) {
  const [{ times, ...page }, setPage] = useState(() => ({ ...make(), times: 0 }))
  reload = () => {
    note("page")
    // At once: inside act() it would only come when the whole day has passed.
    flushSync(() => setPage({ ...make(), times: times + 1 }))
  }
  return (
    <>
      <FreshDay key={times} {...page} />
      <p>{page.until ? "Are you coming?" : `Check in, ${page.day}`}</p>
      {children}
    </>
  )
}
function open(minutesFast: number, children?: React.ReactNode, when = "2026-12-27 08:00") {
  off = minutesFast
  vi.setSystemTime(at(when) + off * MINUTE)
  return render(<Page>{children}</Page>)
}
const pass = (minutes: number) => act(() => vi.advanceTimersByTimeAsync(minutes * MINUTE))
const pages = () => asked.filter(({ what }) => what === "page").length

beforeEach(() => {
  vi.useFakeTimers()
  asked = []
  signal = true
  meanwhile = () => {}
  window.sessionStorage.clear()
  const { location } = window
  vi.stubGlobal("location", new Proxy({}, { get: (_, name) => (name === "reload" ? () => reload() : Reflect.get(location, name)) }))
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === "/api/now") note("time")
    if (!signal || (await meanwhile(url)) === "no signal") throw new TypeError("Failed to fetch")
    return new Response(JSON.stringify({ now: serverNow() }))
  })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("a page that stays open", () => {
  it("moves on when the doors open, however wrong the phone's clock is, and hardly asks before", async () => {
    for (const minutesFast of [0, 5, -5, 120, 24 * 60, -365 * 24 * 60]) {
      open(minutesFast)
      await pass(59)
      expect(screen.getByText("Are you coming?"), `${minutesFast}`).toBeInTheDocument()
      expect(pages(), `${minutesFast}`).toBe(0)
      expect(asked.length, `${minutesFast}`).toBeLessThanOrEqual(3)
      await pass(2)
      expect(screen.getByText("Check in, 2026-12-27"), `${minutesFast}`).toBeInTheDocument()
      // And the next morning it's the next day's.
      await pass(24 * 60)
      expect(screen.getByText("Check in, 2026-12-28"), `${minutesFast}`).toBeInTheDocument()
      // Three doubts for each of the three pages, and two times that it was right.
      expect(asked.length, `${minutesFast}`).toBeLessThanOrEqual(3 * 3 + 4)
      const gaps = asked.filter(({ what }) => what === "time").map((one, i, all) => one.at - (all[i - 1]?.at ?? -Infinity))
      expect(Math.min(...gaps), `${minutesFast}`).toBeGreaterThanOrEqual(25_000)
      cleanup()
      asked = []
    }
  })

  it("stays as it is without signal: an old page still says when and where, and an error doesn't", async () => {
    open(0)
    signal = false
    await pass(90)
    expect(screen.getByText("Are you coming?")).toBeInTheDocument()
    expect(pages()).toBe(0)
    signal = true
    await pass(1)
    expect(screen.getByText("Check in, 2026-12-27")).toBeInTheDocument()
  })

  it("asks if the page is there first, because otherwise the browser would show its own error", async () => {
    open(0)
    meanwhile = (url) => (url === "/api/now" ? null : "no signal")
    await pass(90)
    expect(screen.getByText("Are you coming?")).toBeInTheDocument()
    expect(pages()).toBe(0)
    meanwhile = () => {}
    await pass(1)
    expect(screen.getByText("Check in, 2026-12-27")).toBeInTheDocument()
  })

  it("notices when the browser had kept it since yesterday", async () => {
    open(0)
    const kept = { day: "2026-12-26", now: at("2026-12-26 20:00"), until: null }
    cleanup()
    asked = []
    reload = () => note("page")
    render(<FreshDay {...kept} />)
    await pass(0.1)
    expect(pages()).toBe(1)
    // And when it gets the old one again, it doesn't go on and on.
    cleanup()
    render(<FreshDay {...kept} />)
    await pass(0.1)
    expect(pages()).toBe(1)
  })
})

describe("somebody who is in the middle of something", () => {
  const goOn = () => expect(screen.getByText("Check in, 2026-12-27")).toBeInTheDocument()

  it("isn't disturbed while they type, or have a question open", async () => {
    open(0, <input defaultValue="elijah.quia" />)
    await pass(55)
    act(() => void window.dispatchEvent(new Event("input")))
    await pass(8)
    expect(pages()).toBe(0)
    document.querySelector("input")!.value = ""
    await pass(1)
    goOn()
    cleanup()
    asked = []
    open(0, <div role="dialog">Who&apos;s coming?</div>)
    await pass(55)
    act(() => void window.dispatchEvent(new Event("pointerdown")))
    await pass(8)
    expect(pages()).toBe(0)
  })

  it("isn't disturbed either when they began while the answer was on its way", async () => {
    open(0, <input />)
    meanwhile = (url) => url !== "/api/now" && (document.querySelector("input")!.value = "eli") && window.dispatchEvent(new Event("input"))
    await pass(61)
    expect(pages()).toBe(0)
    expect(screen.getByText("Are you coming?")).toBeInTheDocument()
  })

  it("isn't waited for all day, or what they typed in the morning goes on the morning's list in the evening", async () => {
    open(0, <input defaultValue="elijah.quia" />)
    await pass(61 + 11)
    goOn()
  })
})
