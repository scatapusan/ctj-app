// @vitest-environment jsdom
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeCaches, ORIGIN, startWorker } from "../helpers/worker"

const registration = vi.hoisted(() => ({ now: {} as object | null }))
vi.mock("@/components/public/offline/worker", () => ({ worker: async () => registration.now, keepOnPhone: async () => {}, opensWithoutSignal: async () => false }))

import { generateStaticParams, GET } from "@/app/bible/data/[version]/[book]/route"
import { WholeBibleCard } from "@/components/public/offline/whole-bible-card"
import { readKept, removeWholeBible } from "@/components/public/offline/whole-bible"
import { bookBySlug, BOOKS } from "@/lib/bible/books"
import { BIBLE_VERSION } from "@/lib/bible/chapter"
import { readChapter } from "@/lib/bible/text"

let phone: FakeCaches
/** What the network does with the nth book that's asked for. */
let network: (nth: number) => "comes" | "nothing" | "never"
let asked: string[]

beforeEach(async () => {
  phone = new FakeCaches()
  registration.now = {}
  network = () => "comes"
  asked = []
  vi.stubGlobal("caches", phone)
  vi.stubGlobal(
    "fetch",
    vi.fn(async (address: string, { signal }: RequestInit) => {
      asked.push(address)
      const what = network(asked.length)
      if (what === "nothing") throw new TypeError("Failed to fetch")
      if (what === "never") return new Promise((_, reject) => signal!.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError"))))
      const [, , , version, book] = address.split("/")
      return GET(new Request(ORIGIN + address), { params: Promise.resolve({ version, book }) })
    }),
  )
  vi.stubGlobal("matchMedia", () => ({ matches: false }))
})
afterEach(async () => {
  cleanup()
  await removeWholeBible()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const heading = () => screen.getByRole("heading").textContent
const text = () => document.querySelector("section")!.textContent!
const here = async () => (await phone.paths()).filter((path) => path.startsWith("/bible/data/"))
const keep = () => userEvent.click(screen.getByRole("button", { name: "Keep it" }))

describe("the whole Bible on a phone", () => {
  it("says how big it is first, then brings every book, and the worker finds them", async () => {
    render(<WholeBibleCard />)
    expect(text()).toContain("About 1.3 MB, once.")
    expect(asked).toEqual([])
    await keep()
    expect(await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })).toBeInTheDocument()
    expect(await here()).toHaveLength(66)
    // Whoever loses the signal halfway has the part that's read the most.
    expect(asked.slice(0, 27).sort()).toEqual(BOOKS.filter(({ part }) => part === "new").map(({ slug }) => `/bible/data/${BIBLE_VERSION}/${slug}`).sort())

    const worker = startWorker({ network: (path) => new Response(`<html>${path}</html>`), caches: phone })
    await worker.install()
    for (const { slug, chapters } of BOOKS) expect(await worker.has(`/bible/${slug}/${chapters}`), slug).toBe(true)
  })

  it("reads the same words from the phone as from the server", async () => {
    render(<WholeBibleCard />)
    await keep()
    await waitFor(async () => expect(await here()).toHaveLength(66), { timeout: 10_000 })
    for (const [slug, number] of [["john", 3], ["psalms", 23], ["matthew", 17], ["3-john", 1]] as const) {
      expect(await readKept(bookBySlug(slug)!, number), slug).toEqual(await readChapter(bookBySlug(slug)!, number))
    }
    expect(await readKept(bookBySlug("john")!, 22)).toBeNull()
  })

  it("stops when the signal goes, and goes on from there when it's back", async () => {
    network = (nth) => (nth <= 20 ? "comes" : "nothing")
    render(<WholeBibleCard />)
    await keep()
    await waitFor(() => expect(text()).toMatch(/^Keep the whole Bible on this phone(\d+) of 66 books\. The rest waits for signal\./))
    const sofar = (await here()).length
    expect(sofar).toBeGreaterThanOrEqual(18)
    network = () => "comes"
    asked = []
    act(() => void window.dispatchEvent(new Event("online")))
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    expect(asked).toHaveLength(66 - sofar)
  })

  it("goes on by itself the next time the page is opened", async () => {
    for (const { slug } of BOOKS.slice(0, 40)) await (await phone.open("ctj-bible")).put(`/bible/data/${BIBLE_VERSION}/${slug}`, new Response("{}"))
    render(<WholeBibleCard />)
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    expect(asked).toHaveLength(26)
  })

  it("lets go of an older version once the new one is here", async () => {
    await (await phone.open("ctj-bible")).put("/bible/data/an-older-one/john", new Response("{}"))
    render(<WholeBibleCard />)
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    expect(await here()).not.toContain("/bible/data/an-older-one/john")
  })

  it("can be cancelled halfway and removed afterwards, and then nothing of it is left", async () => {
    network = (nth) => (nth <= 9 ? "comes" : "never")
    render(<WholeBibleCard />)
    await keep()
    await waitFor(() => expect(text()).toContain("9 of 66 books"))
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    expect(await here()).toEqual([])
    expect(text()).toContain("About 1.3 MB")

    network = () => "comes"
    await keep()
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }, { timeout: 10_000 }))
    expect(await here()).toHaveLength(66)
    await userEvent.click(await screen.findByRole("button", { name: "Remove it" }))
    await waitFor(async () => expect(await here()).toEqual([]))
    expect(heading()).toBe("Keep the whole Bible on this phone")
  })

  it("says so when the phone is full, and doesn't blame the signal", async () => {
    vi.spyOn(await phone.open("ctj-bible"), "put").mockRejectedValue(new DOMException("full", "QuotaExceededError"))
    render(<WholeBibleCard />)
    await keep()
    await waitFor(() => expect(text()).toContain("There's no room on this phone"))
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument()
  })

  it("says first that Safari forgets, and that the app doesn't", async () => {
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (iPhone; CPU iPhone OS 17_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1")
    render(<WholeBibleCard />)
    expect(text()).toContain("Safari forgets it after a week away, the app doesn't.")
    cleanup()
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    render(<WholeBibleCard />)
    expect(text()).toContain("About 1.3 MB, once. Then it opens without data.")
  })

  it("isn't offered where a browser can't keep anything, but the app is", async () => {
    registration.now = null
    render(<WholeBibleCard />)
    expect(await screen.findByRole("link", { name: "Show me" })).toHaveAttribute("href", "/install")
    expect(screen.queryByRole("button")).toBeNull()
    cleanup()
    // Nothing to put on the phone first, so nothing to say.
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    render(<WholeBibleCard />)
    await waitFor(() => expect(document.querySelector("section")).toBeNull())
  })

  it("has a file for every book", () => {
    expect(generateStaticParams()).toEqual(BOOKS.map(({ slug }) => ({ version: BIBLE_VERSION, book: slug })))
  })

  it("has a new address when its words change, or phones would go on with the old ones", () => {
    const folder = join(process.cwd(), "content/bible")
    const hash = createHash("sha256")
    for (const file of readdirSync(folder).filter((name) => name.endsWith(".json")).sort()) hash.update(readFileSync(join(folder, file)))
    // Changed content/bible? Give BIBLE_VERSION in lib/bible/chapter.ts another name, and put both here.
    expect([BIBLE_VERSION, hash.digest("hex").slice(0, 16)]).toEqual(["bsb-1", "a7a9dea05f778488"])
  })
})
