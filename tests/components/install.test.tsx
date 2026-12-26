// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { InstallPage } from "@/components/public/install/install"
import { InstallCard } from "@/components/public/install/install-card"
import { catchInstallPrompt } from "@/components/public/install/catch-prompt"
import { Toaster } from "@/components/ui/toaster"
import { manilaDay } from "@/lib/manila"

const LINK = "https://ctj.example/install"
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36"
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
const MESSENGER = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F90 [FBAN/MessengerForiOS;FBAV/463.0.0.38.107]"

let installed: boolean
/** Everything the script in the page's head listens to, so that one test's doesn't hear the next one's. */
let listening: AbortController

function holding(userAgent: string) {
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent)
  // jsdom doesn't have this one.
  Object.defineProperty(navigator, "maxTouchPoints", { value: 5, configurable: true })
}
/** The page's head runs, and then Chrome says that it could. */
function chromeOffers(answer: "accepted" | "dismissed") {
  const event = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), { prompt: vi.fn(async () => {}), userChoice: Promise.resolve({ outcome: answer }) })
  act(() => void window.dispatchEvent(event))
  return event
}

beforeEach(() => {
  installed = false
  listening = new AbortController()
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: installed && query.includes("standalone") }))
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })))
  window.scrollTo = () => {}
  const add = window.addEventListener.bind(window)
  const spy = vi.spyOn(window, "addEventListener").mockImplementation((type: string, listener: unknown) => add(type, listener as EventListener, { signal: listening.signal }))
  window.eval(catchInstallPrompt)
  spy.mockRestore()
})
afterEach(() => {
  cleanup()
  listening.abort()
  window.askToInstall = null
  window.history.replaceState(null, "", "/")
  window.localStorage.clear()
  Reflect.deleteProperty(navigator, "maxTouchPoints")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const words = () => document.querySelector("ol")?.textContent ?? ""
const title = () => screen.getByRole("heading", { level: 1 }).textContent

describe("putting the app on a phone", () => {
  it("shows the way for the phone it's opened on, and what's different afterwards on an iPhone", () => {
    holding(IPHONE)
    render(<InstallPage link={LINK} guess="iphone-safari" />)
    expect(title()).toBe("Put CTJ on your phone")
    expect(document.querySelectorAll("ol li")).toHaveLength(3)
    expect(words()).toMatch(/Tap Share, at the bottom.*Add to Home Screen.*Tap Add/)
    expect(screen.getByText(/Leaders sign in once more/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add it to my phone" })).toBeNull()
  })

  it("goes by the phone itself when the server guessed wrong, as it does for an iPad", () => {
    holding("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15")
    render(<InstallPage link={LINK} guess="laptop" />)
    expect(words()).toMatch(/Tap Share, at the top/)
  })

  it("is one tap where the browser can do it, even if it said so before our code was there", async () => {
    holding(ANDROID)
    const offer = chromeOffers("accepted")
    expect(offer.defaultPrevented).toBe(true)
    render(<InstallPage link={LINK} guess="android-chrome" />)
    expect(document.querySelector("ol")).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Add it to my phone" }))
    expect(offer.prompt).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(title()).toBe("It's on its way"))
    expect(screen.queryByRole("button", { name: "Add it to my phone" })).toBeNull()
  })

  it("shows where it is in the menu after a no, because Chrome only asks once", async () => {
    holding(ANDROID)
    render(<InstallPage link={LINK} guess="android-chrome" />)
    chromeOffers("dismissed")
    await userEvent.click(screen.getByRole("button", { name: "Add it to my phone" }))
    await waitFor(() => expect(words()).toMatch(/three dots.*Add to Home screen/))
    expect(title()).toBe("Put CTJ on your phone")
  })

  it("starts with the way out of Messenger, and gives the address for whoever can't find it", async () => {
    holding(MESSENGER)
    const user = userEvent.setup()
    render(
      <>
        <InstallPage link={LINK} guess="iphone-inside" />
        <Toaster />
      </>,
    )
    expect(words()).toMatch(/First leave this app.*Open in Safari/)
    await user.click(screen.getByRole("button", { name: "Copy the address" }))
    expect(await navigator.clipboard.readText()).toBe(LINK)
    expect(await screen.findByText("Address copied")).toBeInTheDocument()
  })

  it("is never a dead end: every other phone is one tap away, and the screen reader goes there too", async () => {
    holding(ANDROID)
    render(<InstallPage link={LINK} guess="android-chrome" />)
    const others = within(screen.getByText("Not your phone? See the others.").closest("details")!).getAllByRole("button", { hidden: true })
    expect(others.map((one) => one.textContent)).toEqual(expect.arrayContaining(["iPhone, in Safari", "Android phone, in Samsung's own browser", "A poster for the wall"]))
    expect(others.map((one) => one.textContent)).not.toContain("Android phone, in Chrome")
    await userEvent.click(others.find((one) => one.textContent === "iPhone, in Safari")!)
    expect(title()).toBe("iPhone, in Safari")
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus()
    expect(words()).toMatch(/Tap Share, at the bottom/)
    // Back is to their own phone, and not away from here.
    act(() => window.history.replaceState(null, "", "/install"))
    expect(title()).toBe("Put CTJ on your phone")
    expect(words()).toMatch(/Tap the three dots, at the top/)
  })

  it("can be sent to someone for the phone they have, and shrugs at one that doesn't exist", () => {
    holding(ANDROID)
    window.history.replaceState(null, "", "/install?phone=iphone-safari-26")
    render(<InstallPage link={LINK} guess="android-chrome" />)
    expect(words()).toMatch(/three dots, then Share/)
    cleanup()
    for (const name of ["constructor", "nokia", ""]) {
      window.history.replaceState(null, "", `/install?phone=${name}`)
      render(<InstallPage link={LINK} guess="android-chrome" />)
      expect(title(), name).toBe("Put CTJ on your phone")
      cleanup()
    }
  })

  it("says so when they're in the app already", () => {
    holding(ANDROID)
    installed = true
    render(<InstallPage link={LINK} guess="android-chrome" />)
    expect(title()).toBe("You're in the app")
    expect(document.querySelector("ol")).toBeNull()
  })
})

describe("the offer on the front page", () => {
  const card = () => screen.queryByRole("region", { name: "Put CTJ on your phone" })
  const cameBefore = () => window.localStorage.setItem("ctj-first-day", "2026-01-01")

  it("is for people who come back on another day, or who checked in here", () => {
    holding(ANDROID)
    render(<InstallCard remembered={false} busy={false} />)
    expect(card()).toBeNull()
    expect(window.localStorage.getItem("ctj-first-day")).toBe(manilaDay())
    cleanup()
    // Again, five minutes later.
    render(<InstallCard remembered={false} busy={false} />)
    expect(card()).toBeNull()
    cleanup()
    render(<InstallCard remembered busy={false} />)
    expect(card()).not.toBeNull()
    cleanup()
    cameBefore()
    render(<InstallCard remembered={false} busy={false} />)
    expect(within(card()!).getByRole("link", { name: "Show me how" })).toHaveAttribute("href", "/install")
  })

  it("isn't there while people check in, on a laptop, or in the app itself", () => {
    cameBefore()
    holding(ANDROID)
    render(<InstallCard remembered busy />)
    expect(card()).toBeNull()
    cleanup()
    holding("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36")
    render(<InstallCard remembered busy={false} />)
    expect(card()).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
    cleanup()
    holding(ANDROID)
    installed = true
    render(<InstallCard remembered busy={false} />)
    expect(card()).toBeNull()
    // And its browser, which shares our cookies, won't offer it either.
    expect(fetch).toHaveBeenCalledWith("/install/not-now", expect.objectContaining({ method: "POST" }))
  })

  it("goes away at once after Not now, and tells the server, because an iPhone forgets", async () => {
    cameBefore()
    holding(IPHONE)
    render(<InstallCard remembered busy={false} />)
    await userEvent.click(screen.getByRole("button", { name: "Not now" }))
    expect(card()).toBeNull()
    expect(fetch).toHaveBeenCalledWith("/install/not-now", expect.objectContaining({ method: "POST", keepalive: true }))
  })

  it("asks right there where the browser can, and doesn't ask again once it's done", async () => {
    cameBefore()
    holding(ANDROID)
    chromeOffers("accepted")
    render(<InstallCard remembered busy={false} />)
    await userEvent.click(screen.getByRole("button", { name: "Add it" }))
    expect(await screen.findByRole("heading", { name: "It's on its way" })).toBeInTheDocument()
    expect(screen.queryByRole("button")).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})
