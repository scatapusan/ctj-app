// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { InTheApp } from "@/components/public/install/in-the-app"

type Consumer = (launch: { targetURL?: string }) => void
let launch: Consumer
let went: string[]

beforeEach(() => {
  went = []
  vi.useFakeTimers()
  window.launchQueue = { setConsumer: (consumer) => void (launch = consumer) }
  const { location } = window
  vi.stubGlobal("location", new Proxy({}, { get: (_, name) => (name === "assign" ? (address: string) => void went.push(address) : Reflect.get(location, name)) }))
})
afterEach(() => {
  cleanup()
  delete window.launchQueue
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("opening the app while it's open", () => {
  it("goes where a shortcut or a scanned code goes, in the window that's there", () => {
    render(<InTheApp />)
    vi.advanceTimersByTime(60_000)
    launch({ targetURL: "https://ctj.example/attend?event=1" })
    launch({ targetURL: "https://ctj.example/admin/checkin" })
    expect(went).toEqual(["/attend?event=1", "/admin/checkin"])
  })

  it("brings back the page they were on when it was only the icon", () => {
    render(<InTheApp />)
    vi.advanceTimersByTime(60_000)
    launch({ targetURL: "https://ctj.example/" })
    launch({})
    expect(went).toEqual([])
  })

  it("puts on the look that a link asks for, and stays on the page", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    vi.stubGlobal("fetch", vi.fn(async () => new Response()))
    render(<InTheApp />)
    vi.advanceTimersByTime(60_000)
    launch({ targetURL: "https://ctj.example/?look=young-adult" })
    expect(document.documentElement.dataset.look).toBe("young-adult")
    expect(document.cookie).toContain("ctj_look=young-adult.light")
    launch({ targetURL: "https://ctj.example/?look=sparkly" })
    expect(document.documentElement.dataset.look).toBe("young-adult")
    expect(went).toEqual([])
    delete document.documentElement.dataset.look
    document.cookie = "ctj_look=;max-age=0;path=/"
  })

  it("doesn't load a page twice when that's what started it", () => {
    render(<InTheApp />)
    launch({ targetURL: "https://ctj.example/admin/checkin" })
    expect(went).toEqual([])
  })

  it("is fine in every browser that has never heard of this", () => {
    delete window.launchQueue
    expect(() => render(<InTheApp />)).not.toThrow()
  })
})

describe("the picture while it starts", () => {
  const picture = () => document.querySelector<HTMLLinkElement>("link[rel=apple-touch-startup-image]")
  const holding = (userAgent: string) => vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent)
  const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"

  it("is asked for at the size of this iPhone's screen, before the app is on it", () => {
    holding(IPHONE)
    vi.stubGlobal("devicePixelRatio", 3)
    vi.stubGlobal("screen", { width: 390, height: 844 })
    render(<InTheApp />)
    expect(picture()!.getAttribute("href")).toBe("/install/launch?w=1170&h=2532")
    cleanup()
    expect(picture()).toBeNull()

    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    render(<InTheApp />)
    expect(picture()).toBeNull()
  })

  it("costs an Android phone nothing", () => {
    holding("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36")
    render(<InTheApp />)
    expect(picture()).toBeNull()
  })
})
