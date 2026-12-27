// @vitest-environment jsdom
import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeCaches, ORIGIN, startWorker } from "../helpers/worker"

// Every tap here comes right after the last one, in the same spot. whole-bible-double-tap.test.tsx has the real thing.
vi.mock("@/components/ui/steady-taps", () => ({ SteadyTaps: ({ children }: { children: React.ReactNode }) => children }))
const keeping = vi.hoisted(() => ({ can: "yes" as "yes" | "no" | "off" }))
vi.mock("@/components/public/offline/worker", () => ({ canKeep: async () => keeping.can, keepOnPhone: async () => {}, opensWithoutSignal: async () => false }))

import { generateStaticParams, GET } from "@/app/bible/data/[version]/[book]/route"
import { WholeBibleCard } from "@/components/public/offline/whole-bible-card"
import { readKept, removeWholeBible } from "@/components/public/offline/whole-bible"
import { bookBySlug, BOOKS } from "@/lib/bible/books"
import { FILES } from "@/lib/bible/chapter"
import { keep as keepOnPhone } from "@/lib/bible/on-this-phone"
import { readChapter } from "@/lib/bible/text"
import { OURS } from "@/lib/bible/versions"

let phone: FakeCaches
/** What the network does with the nth book that's asked for. */
let network: (nth: number) => "comes" | "nothing" | "never"
let asked: string[]

beforeEach(async () => {
  phone = new FakeCaches()
  keeping.can = "yes"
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
    expect(asked.slice(0, 27).sort()).toEqual(BOOKS.filter(({ part }) => part === "new").map(({ slug }) => `/bible/data/${FILES.bsb}/${slug}`).sort())

    const worker = startWorker({ network: (path) => new Response(`<html>${path}</html>`), caches: phone })
    await worker.install()
    for (const { slug, chapters } of BOOKS) expect(await worker.has(`/bible/${slug}/${chapters}`), slug).toBe(true)
  })

  it("reads the same words from the phone as from the server", async () => {
    render(<WholeBibleCard />)
    await keep()
    await waitFor(async () => expect(await here()).toHaveLength(66), { timeout: 10_000 })
    for (const [slug, number] of [["john", 3], ["psalms", 23], ["matthew", 17], ["3-john", 1]] as const) {
      expect(await readKept(bookBySlug(slug)!, number), slug).toEqual({ version: "bsb", text: await readChapter(bookBySlug(slug)!, number) })
    }
    expect(await readKept(bookBySlug("john")!, 22)).toBeNull()
  })

  it("is another one for whoever reads in that, and each can go without the other", async () => {
    render(<WholeBibleCard />)
    await keep()
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    act(() => keepOnPhone("ctj-bible-in", "kjv"))
    expect(await screen.findByRole("heading", { name: "Keep the whole KJV on this phone" })).toBeInTheDocument()
    // It isn't here yet. Another one is better than nothing, and it says which.
    const john = bookBySlug("john")!
    expect((await readKept(john, 3, "kjv"))!.version).toBe("bsb")
    await keep()
    await screen.findByRole("heading", { name: "The whole KJV is on this phone" }, { timeout: 10_000 })
    expect(await readKept(john, 3, "kjv")).toEqual({ version: "kjv", text: await readChapter(john, 3, "kjv") })
    expect(await here()).toHaveLength(132)
    await userEvent.click(screen.getByRole("button", { name: "Remove" }))
    await userEvent.click(within(await screen.findByRole("alertdialog", { name: "Remove the KJV from this phone?" })).getByRole("button", { name: "Remove it" }))
    await waitFor(async () => expect(await here()).toHaveLength(66))
    expect((await here()).every((path) => path.startsWith("/bible/data/bsb-1/"))).toBe(true)
    // A publisher's can't be kept, so there it's the first one again.
    act(() => keepOnPhone("ctj-bible-in", "niv"))
    expect(await screen.findByRole("heading", { name: "The whole Bible is on this phone" })).toBeInTheDocument()
    act(() => keepOnPhone("ctj-bible-in", "bsb"))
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
    for (const { slug } of BOOKS.slice(0, 40)) await (await phone.open("ctj-bible")).put(`/bible/data/${FILES.bsb}/${slug}`, new Response("{}"))
    render(<WholeBibleCard />)
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    expect(asked).toHaveLength(26)
  })

  it("waits for another tab that's fetching it, instead of fetching it a second time", async () => {
    let otherTabIsDone = () => {}
    const turn = new Promise<void>((resolve) => (otherTabIsDone = resolve))
    Object.defineProperty(navigator, "locks", { value: { request: (_name: string, _how: object, job: () => Promise<void>) => turn.then(job) }, configurable: true })
    render(<WholeBibleCard />)
    await keep()
    for (const { slug } of BOOKS) await (await phone.open("ctj-bible")).put(`/bible/data/${FILES.bsb}/${slug}`, new Response("{}"))
    otherTabIsDone()
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" })
    expect(asked).toEqual([])
    Reflect.deleteProperty(navigator, "locks")
  })

  it("lets go of an older version once the new one is here", async () => {
    await (await phone.open("ctj-bible")).put("/bible/data/bsb-0/john", new Response("{}"))
    render(<WholeBibleCard />)
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
    expect(await here()).not.toContain("/bible/data/bsb-0/john")
  })

  it("can be cancelled halfway and removed afterwards, and then nothing of it is left", async () => {
    network = (nth) => (nth <= 9 ? "comes" : "never")
    render(<WholeBibleCard />)
    await keep()
    await waitFor(() => expect(text()).toContain("9 of 66 books"))
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    const question = within(await screen.findByRole("alertdialog"))
    expect(question.getByText("The 9 books that are on this phone already go away too.")).toBeInTheDocument()
    await userEvent.click(question.getByRole("button", { name: "Go on" }))
    expect(await here()).toHaveLength(9)
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))
    await userEvent.click(await screen.findByRole("button", { name: "Stop and remove" }))
    await waitFor(async () => expect(await here()).toEqual([]))
    expect(text()).toContain("About 1.3 MB")

    network = () => "comes"
    await keep()
    await userEvent.click(await screen.findByRole("button", { name: "Remove" }, { timeout: 10_000 }))
    expect(await here()).toHaveLength(66)
    await userEvent.click(await screen.findByRole("button", { name: "Remove it" }))
    await waitFor(async () => expect(await here()).toEqual([]))
    expect(heading()).toBe("Keep the whole Bible on this phone")
  })

  it("stops waiting on Wi-Fi with no internet behind it, and goes on by itself when there is", async () => {
    network = (nth) => (nth <= 9 ? "comes" : "never")
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"], shouldAdvanceTime: true })
    render(<WholeBibleCard />)
    fireEvent.click(screen.getByRole("button", { name: "Keep it" }))
    await waitFor(() => expect(text()).toContain("9 of 66 books"))
    await act(() => vi.advanceTimersByTimeAsync(26_000))
    expect(text()).toContain("9 of 66 books. The rest waits for signal.")
    network = () => "comes"
    await act(() => vi.advanceTimersByTimeAsync(16_000))
    vi.useRealTimers()
    await screen.findByRole("heading", { name: "The whole Bible is on this phone" }, { timeout: 10_000 })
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
    keeping.can = "no"
    render(<WholeBibleCard />)
    expect(await screen.findByRole("link", { name: "Show me" })).toHaveAttribute("href", "/install")
    expect(screen.queryByRole("button")).toBeNull()
    cleanup()
    // Nothing to put on the phone first, so nothing to say.
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    render(<WholeBibleCard />)
    await waitFor(() => expect(document.querySelector("section")).toBeNull())
  })

  it("isn't offered at all when we've switched it off for everyone", async () => {
    keeping.can = "off"
    render(<WholeBibleCard />)
    await waitFor(() => expect(document.querySelector("section")).toBeNull())
  })

  it("has a file for every book", () => {
    expect(generateStaticParams()).toEqual(OURS.flatMap(({ id }) => BOOKS.map(({ slug }) => ({ version: FILES[id], book: slug }))))
  })

  it("has a new address when its words change, or phones would go on with the old ones", () => {
    const words = (name: string) => {
      const folder = join(process.cwd(), "content", name)
      const hash = createHash("sha256")
      for (const file of readdirSync(folder).filter((name) => name.endsWith(".json")).sort()) hash.update(readFileSync(join(folder, file)))
      return hash.digest("hex").slice(0, 16)
    }
    // Changed one of them? Give it another number in FILES in lib/bible/chapter.ts, and put both here.
    expect([FILES.bsb, words("bible")]).toEqual(["bsb-1", "a7a9dea05f778488"])
    expect([FILES.kjv, words("bible-kjv")]).toEqual(["kjv-1", "0f12755de2367e82"])
  })
})
