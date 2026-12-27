// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import Link from "next/link"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeCaches } from "../helpers/worker"

const phone = vi.hoisted(() => ({ opens: [] as string[] }))
vi.mock("@/components/public/offline/worker", () => ({
  worker: async () => ({}),
  keepOnPhone: async () => {},
  opensWithoutSignal: async (address: string) => phone.opens.includes(address),
}))
vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { Find } from "@/components/public/bible/find"
import { Reader } from "@/components/public/offline/reader"
import { WithoutSignal } from "@/components/public/offline/without-signal"
import { PublicShell } from "@/components/public/shell"
import { SomethingSerious } from "@/components/public/study/something-serious"
import { Toaster } from "@/components/ui/toaster"
import { BOOKS, bookByCode } from "@/lib/bible/books"
import { FILES } from "@/lib/bible/chapter"
import type { OurVersion } from "@/lib/bible/versions"
import { openBook } from "@/lib/bible/text"
import { heardBack } from "@/lib/signal"
import { planBriefs } from "@/lib/studies/plans"
import { router } from "../helpers/navigation"

let caches: FakeCaches
/** Where our code sent the browser. The one in here can't go anywhere. */
let went: string[]
let online: boolean

beforeEach(() => {
  caches = new FakeCaches()
  phone.opens = []
  went = []
  online = false
  vi.stubGlobal("caches", caches)
  vi.stubGlobal("fetch", vi.fn(async () => { if (!online) throw new TypeError("Failed to fetch"); return new Response() }))
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online)
  const instead: Partial<Location> = { assign: (address) => void went.push(String(address)), replace: (address) => void went.push(String(address)), reload: () => void went.push("again") }
  const { location } = window
  vi.stubGlobal("location", new Proxy({}, { get: (_, name) => instead[name as "assign"] ?? Reflect.get(location, name) }))
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} })
  window.scrollTo = () => {}
})
afterEach(() => {
  cleanup()
  heardBack(true)
  window.localStorage.clear()
  window.history.replaceState(null, "", "/")
  router.push.mockReset()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

/** A page kept on the phone, the way public/sw.js keeps it. */
const keep = async (path: string, title = path, about = "") =>
  (await caches.open("ctj-pages-1")).put(path, new Response(`<html><head><title>${title} · CTJCC Marikina</title><meta name="description" content="${about}"></head></html>`))
const keepBook = async (code: string, version: OurVersion = "bsb") => {
  const book = bookByCode(code)
  await (await caches.open("ctj-bible")).put(`/bible/data/${FILES[version]}/${book.slug}`, Response.json(await openBook(book, version)))
}
const links = () => within(screen.getByRole("main")).queryAllByRole("link").map((link) => link.getAttribute("href"))

describe("a tap that gets no answer", () => {
  const tapTab = (name: string) => {
    document.addEventListener("click", (event) => event.preventDefault(), { once: true })
    // Along the bottom, or along the top on a laptop.
    fireEvent.click(screen.getAllByRole("link", { name })[0])
  }

  it("says so after a while on Wi-Fi with no internet behind it, instead of nothing at all", async () => {
    vi.useFakeTimers()
    render(<><PublicShell tab="study">A lesson</PublicShell><Toaster /></>)
    // Connected, as far as the phone knows, and nothing ever comes.
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true)
    vi.stubGlobal("fetch", () => new Promise(() => {}))
    tapTab("Pray")
    await act(() => vi.advanceTimersByTimeAsync(3000))
    expect(screen.queryByText("No signal")).toBeNull()
    await act(() => vi.advanceTimersByTimeAsync(6000))
    expect(screen.getByText("No signal")).toBeInTheDocument()
  })

  it("loads the page in full when they tap it again, because Next would go on waiting for the first answer", async () => {
    vi.useFakeTimers()
    online = true
    render(<PublicShell tab="study">A lesson</PublicShell>)
    tapTab("Bible")
    await act(() => vi.advanceTimersByTimeAsync(2000))
    // Twice, to be sure. The first one may still come.
    tapTab("Bible")
    expect(went).toEqual([])
    await act(() => vi.advanceTimersByTimeAsync(5000))
    tapTab("Bible")
    expect(went).toEqual([expect.stringMatching(/\/bible$/)])
  })

  it("says nothing when it's only slow, or when the page has come", async () => {
    vi.useFakeTimers()
    online = true
    const { unmount } = render(<><PublicShell tab="study">A lesson</PublicShell><Toaster /></>)
    tapTab("Pray")
    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(screen.queryByText("No signal")).toBeNull()
    const fetch = vi.fn(() => new Promise(() => {}))
    vi.stubGlobal("fetch", fetch)
    tapTab("Pray")
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(9000))
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe("a tap without signal", () => {
  /** Whether the tap got through to the browser. */
  async function tap(name: string) {
    let through = false
    const end = (event: Event) => {
      through = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener("click", end)
    await userEvent.click(screen.getByRole("link", { name }))
    document.removeEventListener("click", end)
    return through
  }
  const page = (
    <>
      <PublicShell>
        <Link href="/bible/john/4">John 4</Link>
        <a href="/me">My details</a>
        <a href="#delete">Further down</a>
        <a href="/study/the-vine" target="_blank">
          In a tab of its own
        </a>
        <a href="https://www.bible.com/bible/111/JHN.3.NIV" target="_blank" rel="noreferrer">
          NIV
        </a>
        <SomethingSerious />
      </PublicShell>
      <Toaster />
    </>
  )

  it("stays on the page and says why, when that one isn't here", async () => {
    render(page)
    expect(await tap("My details")).toBe(false)
    expect(await screen.findByText("No signal")).toBeInTheDocument()
    expect(await tap("NIV")).toBe(false)
  })

  it("goes to what's on the phone, without a word", async () => {
    phone.opens = ["/bible/john/4"]
    render(page)
    expect(await tap("John 4")).toBe(false)
    await waitFor(() => expect(went).toEqual([`${window.location.origin}/bible/john/4`]))
    expect(screen.queryByText("No signal")).toBeNull()
  })

  it("never gets between somebody and a number to call", async () => {
    render(page)
    expect(await tap("911")).toBe(true)
    expect(await tap("1553")).toBe(true)
  })

  it("leaves alone what doesn't take this page away", async () => {
    render(page)
    expect(await tap("Further down")).toBe(true)
    expect(await tap("In a tab of its own")).toBe(true)
  })

  it("asks once more when the phone is connected, and goes on by itself if there's an answer", async () => {
    online = true
    heardBack(false)
    render(page)
    expect(await tap("My details")).toBe(false)
    // In full: Next may still be waiting for an answer from before that never comes.
    await waitFor(() => expect(went).toEqual([expect.stringMatching(/\/me$/)]))
    // Back to normal: the next one isn't held up.
    expect(await tap("My details")).toBe(true)
  })
})

describe("searching the Bible without signal", () => {
  async function look(typed: string) {
    render(
      <>
        <Find q="" longest={200} />
        <Toaster />
      </>,
    )
    await userEvent.type(screen.getByRole("searchbox"), `${typed}{Enter}`)
  }

  it("needs signal for a word, and says so", async () => {
    await look("love")
    expect(await screen.findByText("You can search when it's back.")).toBeInTheDocument()
    // They may have typed what hurts. Calling needs no signal.
    await userEvent.click(screen.getByRole("button", { name: /Is someone hurting you, or do you want to hurt yourself\?/ }))
    expect(within(await screen.findByRole("dialog", { name: "Who you can call" })).getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911")
    expect(router.push).not.toHaveBeenCalled()
  })

  it("opens a passage that's on the phone", async () => {
    phone.opens = ["/bible/john/15?v=5"]
    await look("jn 15:5")
    await waitFor(() => expect(went).toEqual(["/bible/john/15?v=5"]))
    expect(screen.queryByText("You can search when it's back.")).toBeNull()
  })

  it("opens it in the Bible they name, and not in the one the phone reads in", async () => {
    window.localStorage.setItem("ctj-bible-in", "bsb")
    phone.opens = ["/bible/john/3?v=16", "/bible/john/3/kjv?v=16", "/bible/john/3/niv?v=16"]
    await look("John 3:16 KJV")
    await waitFor(() => expect(went).toEqual(["/bible/john/3/kjv?v=16"]))
    cleanup()
    // That page says that the NIV needs signal, and has the chapter in ours.
    await look("John 3:16 niv")
    await waitFor(() => expect(went.at(-1)).toBe("/bible/john/3/niv?v=16"))
  })
})

describe("the page in place of one that isn't here", () => {
  const open = async (address: string) => {
    window.history.replaceState(null, "", address)
    render(<WithoutSignal plans={planBriefs} />)
    await act(async () => {})
  }

  it.each([
    ["/", /At church now\? Go to a leader at the door/],
    ["/attend?event=1", /Checking in needs signal.*They'll check you in/],
    ["/me", /Your own page needs signal/],
    ["/admin/checkin", /write down who comes/],
    ["/bible?q=love", /Finding a verse needs signal/],
    ["/bible/john/4", /This chapter isn't on this phone yet/],
    ["/study/the-way", /This lesson isn't on this phone yet/],
    ["/privacy", /This page needs signal to open/],
  ])("says what %s needs", async (address, why) => {
    await open(address)
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("No signal right now.")
    expect(screen.getByRole("main")).toHaveTextContent(why)
  })

  it("links to nothing that wouldn't open, and says how to have something next time", async () => {
    await open("/me")
    expect(links()).toEqual([])
    expect(screen.getByText(/open the Bible here and tap Keep it/)).toBeInTheDocument()
  })

  it("has what's on this phone, by name, the last one first", async () => {
    await keep("/offline")
    await keep("/bible/offline")
    await keep("/study")
    await keep("/bible/psalms/23", "Psalm 23")
    await keep("/bible/john/3", "John 3")
    await keep("/study/the-vine", "The vine", "John 15:1-11. Stay close to Jesus, and good things will grow.")
    await keep("/study/the-vine/lead", "Leading The vine")
    await keep("/study/plans/start-here", "Start here")
    await keep("/study/plans/start-here/2", "Day 2")
    window.localStorage.setItem("ctj-plans", JSON.stringify({ "start-here": [1] }))
    await open("/")
    await screen.findByRole("heading", { name: "But you can read" })
    expect(links()).toEqual(["/study/the-vine", "/study/plans/start-here/2", "/bible/john/3", "/bible/psalms/23"])
    expect(screen.getByRole("link", { name: /The vine\s*John 15:1-11/ })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Start here\s*Day 2 is next/ })).toBeInTheDocument()
  })

  it("offers the whole Bible once all of it is here, instead of a few chapters", async () => {
    for (const { slug } of BOOKS) await (await caches.open("ctj-bible")).put(`/bible/data/${FILES.bsb}/${slug}`, new Response("{}"))
    await keep("/bible/john/3", "John 3")
    window.localStorage.setItem("ctj-bible", "Mark 5")
    await open("/")
    // Its page with all the books may not be here, but every chapter is.
    expect(await screen.findByRole("link", { name: /The whole Bible\s*You were at Mark 5/ })).toHaveAttribute("href", "/bible/mark/5")
    expect(screen.queryByRole("link", { name: "John 3" })).toBeNull()
  })

  it("says which Bible is whole here, also when it isn't the one they read in now", async () => {
    for (const { slug } of BOOKS) await (await caches.open("ctj-bible")).put(`/bible/data/${FILES.kjv}/${slug}`, new Response("{}"))
    await open("/me")
    expect(await screen.findByRole("link", { name: /The whole KJV\s*Any book, any chapter/ })).toHaveAttribute("href", "/bible/matthew/1/kjv")
    expect(screen.queryByText(/There's nothing to read/)).toBeNull()
  })

  it("has the part of the Bible that has come so far", async () => {
    for (const { slug } of BOOKS.filter(({ part }) => part === "new")) await (await caches.open("ctj-bible")).put(`/bible/data/${FILES.bsb}/${slug}`, new Response("{}"))
    await open("/")
    expect(await screen.findByRole("link", { name: /27 books of the Bible\s*The others come when there's signal/ })).toHaveAttribute("href", "/bible/matthew/1")
    expect(screen.queryByText(/There's nothing to read/)).toBeNull()
  })

  it("says that it's us, and not their signal, when our server is down", async () => {
    document.documentElement.dataset.serverDown = ""
    online = true
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 503 }))
    await open("/me")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("The app isn't working right now.")
    expect(screen.getByRole("main")).toHaveTextContent("It's not your phone.")
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Still not working.")).toBeInTheDocument()
    expect(went).toEqual([])
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 200 }))
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(went).toEqual(["again"]))
    delete document.documentElement.dataset.serverDown
  })

  it("opens their page when its answer came after all, too late for the worker", async () => {
    await open("/attend")
    online = true
    act(() => heardBack(true))
    expect(went).toEqual(["again"])
  })

  it("still has the way to the numbers in place of Pray, because a call needs no data", async () => {
    await open("/pray")
    await userEvent.click(screen.getByRole("button", { name: /Is someone hurting you, or do you want to hurt yourself\?/ }))
    expect(within(await screen.findByRole("dialog", { name: "Who you can call" })).getByRole("link", { name: "911" })).toHaveAttribute("href", "tel:911")
    cleanup()
    await open("/bible?q=i+want+to+die")
    expect(screen.getByRole("button", { name: /Is someone hurting you/ })).toBeInTheDocument()
    cleanup()
    await open("/me")
    expect(screen.queryByRole("button", { name: /Is someone hurting you/ })).toBeNull()
  })

  it("tells a leader that check-ins from the door are safe", async () => {
    window.localStorage.setItem("ctj-door-1", JSON.stringify({ a: "2026-12-26T07:00:00Z", b: "2026-12-26T07:01:00Z" }))
    await open("/admin/checkin")
    expect(screen.getByText(/^2 check-ins are safe on this phone\. They're sent as soon as you open the leaders' pages with signal\.$/)).toBeInTheDocument()
  })

  it("looks before it loads the page again, and says when there's still nothing", async () => {
    await open("/me")
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("Still no signal.")).toBeInTheDocument()
    expect(went).toEqual([])
    online = true
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(went).toEqual(["again"]))
  })

  it("goes to the page they asked for by itself, once there's really something behind the Wi-Fi", async () => {
    vi.useFakeTimers()
    await open("/me")
    // Connected, but nothing answers. Some phones say this just before they lose it again.
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"))
    online = true
    window.dispatchEvent(new Event("online"))
    await vi.advanceTimersByTimeAsync(1000)
    expect(went).toEqual([])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(went).toEqual(["again"])
  })
})

describe("a chapter from the phone itself", () => {
  const open = (address: string) => {
    window.history.replaceState(null, "", address)
    render(<Reader notHere={<p>It isn&apos;t here</p>} />)
  }

  it("looks the way it always does, address and all", async () => {
    await keepBook("JHN")
    open("/bible/john/3?v=16-18")
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/^John 3/)
    expect(screen.getByRole("main")).toHaveTextContent("For God so loved the world")
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4")
    expect(screen.getByRole("link", { name: "Previous: John 2" })).toHaveAttribute("href", "/bible/john/2")
    const marked = () => [...document.querySelectorAll<HTMLElement>("[data-verse].bg-secondary")].map((one) => one.dataset.verse)
    await waitFor(() => expect(marked()).toEqual(["16", "17", "18"]))
    expect(screen.getByRole("button", { name: "Bigger text" })).toBeInTheDocument()
    expect(document.title).toBe("John 3 · CTJCC Marikina")
    await userEvent.click(screen.getByRole("button", { name: "Verse 17" }))
    expect(screen.getByRole("region", { name: "John 3:17, chosen" })).toBeInTheDocument()
  })

  it("is in the Bible they read in, or in the one that's here, and then it says so", async () => {
    await keepBook("JHN")
    open("/bible/john/3/kjv")
    expect(await screen.findByText("The KJV isn't on this phone, so this is the BSB.")).toBeInTheDocument()
    expect(screen.getByRole("main")).toHaveTextContent("have eternal life")
    // They still read in the KJV. The next chapter may come, and so may this one.
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4/kjv")
    await userEvent.click(screen.getByRole("button", { name: /^Bible: ?BSB/ }))
    const kjv = within(await screen.findByRole("dialog", { name: "Which Bible?" })).getByRole("link", { name: /^KJV/ })
    await userEvent.click(kjv)
    expect(went).toEqual([])
    online = true
    await userEvent.click(kjv)
    await waitFor(() => expect(went).toEqual(["again"]))
    went = []
    online = false
    cleanup()
    await keepBook("JHN", "kjv")
    open("/bible/john/3/kjv")
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(/^John 3/)
    expect(screen.getByRole("main")).toHaveTextContent("whosoever believeth")
    expect(screen.queryByText(/isn't on this phone/)).toBeNull()
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4/kjv")
    cleanup()
    // Theirs is never kept.
    open("/bible/john/3/niv")
    expect(await screen.findByText("The NIV needs signal, so this is the BSB.")).toBeInTheDocument()
  })

  it("doesn't leave a verse that only the King James has at a link that does nothing", async () => {
    await keepBook("MAT")
    render(<Toaster />)
    open("/bible/matthew/17/kjv?v=21")
    const link = await screen.findByRole("link", { name: "Read it in the King James" })
    expect(link).toHaveAttribute("href", "/bible/matthew/17/kjv?v=21")
    await userEvent.click(link)
    expect(await screen.findByText("The KJV opens when it's back.")).toBeInTheDocument()
    expect(went).toEqual([])
    online = true
    await userEvent.click(link)
    await waitFor(() => expect(went).toEqual(["again"]))
  })

  it("goes to the page they've read in another Bible, when that's what is here", async () => {
    await keep("/bible/john/4")
    await keep("/bible/john/3/kjv")
    open("/bible/john/3?v=16")
    await waitFor(() => expect(went).toEqual(["/bible/john/3/kjv?v=16"]))
    cleanup()
    open("/bible/john/4/kjv")
    await waitFor(() => expect(went.at(-1)).toBe("/bible/john/4"))
    cleanup()
    open("/bible/john/4/niv")
    await waitFor(() => expect(went).toHaveLength(3))
    expect(went.at(-1)).toBe("/bible/john/4")
  })

  it("says so for a book that hasn't come yet, and a chapter there isn't", async () => {
    await keepBook("JHN")
    for (const address of ["/bible/mark/1", "/bible/john/22", "/bible/hezekiah/1", "/bible/1-john/1"]) {
      open(address)
      expect(await screen.findByText("It isn't here"), address).toBeInTheDocument()
      cleanup()
    }
  })
})
