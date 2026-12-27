import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FakeCaches, startWorker, type Network } from "../helpers/worker"

/**
 * public/sw.js decides what a phone keeps. What it must never keep is people:
 * these tests are what stands between a check-in and a phone that gets lent.
 */

const NAME = "Kyla Evangelista"
const NEVER = [
  "/",
  "/?event=1",
  "/admin",
  "/admin/checkin",
  "/admin/members/1",
  "/admin/login",
  "/me",
  "/attend?event=1",
  "/retreat?event=1",
  "/pray",
  "/pray/1",
  "/privacy",
  "/api/attend/lookup",
  "/api/admin/members",
  "/calendar?event=1",
  "/og?study=the-vine",
  "/verse?ref=John+3:16",
  "/bible?q=love",
  "/bible/offline/more",
  "/study/the-vine/edit",
  "/study/plans/mark/1/more",
  // These belong to a publisher.
  "/bible/john/3/niv",
  "/bible/john/3/esv",
]
const KEPT = ["/bible", "/study", "/install", "/bible/john/3", "/bible/john/3/kjv", "/bible/1-corinthians/13", "/study/the-vine", "/study/the-vine/lead", "/study/plans/mark", "/study/plans/mark/16"]

/** A page of ours: some words, a script of its own, and one that every page has. */
const html = (path: string, words = path) =>
  `<html><link rel="stylesheet" href="/_next/static/css/app.css"><script src="/_next/static/chunks/polyfills-1.js" nomodule></script>` +
  `<script src="/_next/static/chunks/main.js"></script><body>${words}</body><script>self.__next_f.push([1,"I[1,[\\"static/chunks${path.replace(/[^/a-z0-9]/g, "_")}/page.js\\"]"])</script></html>`

const page = (path: string, words?: string) =>
  new Response(html(path, words), { headers: { "Content-Type": "text/html", Date: new Date().toUTCString() } })
const site: Network = (path) => (path.startsWith("/_next/static/") ? new Response(`code of ${path}`) : page(path.split("?")[0]))
/** The same site, but every answer has a person in it. */
const withPeople: Network = (path, init) => (path.startsWith("/_next/static/") || init.credentials === "omit" ? site(path, init) : page(path, NAME))
const noSignal: Network = () => "nothing"

async function ready(network: Network = site) {
  const worker = startWorker({ network })
  await worker.install()
  await worker.activate()
  return worker
}
const words = async (response: Response | null) => /<body>(.*)<\/body>/.exec((await response?.text()) ?? "")?.[1]

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe("what stays on a phone", () => {
  it("is never someone's page, a check-in, the console, a prayer, a search or anything from the server's own addresses", async () => {
    const worker = await ready(withPeople)
    const before = await worker.caches.paths()
    for (const address of NEVER) {
      await worker.open(address)
      await worker.part(address)
      await worker.get(address)
      await worker.opened(address)
      expect(await worker.has(address), address).toBe(false)
    }
    expect((await worker.caches.paths()).filter((path) => !before.includes(path))).toEqual([])
    expect(await worker.caches.everyWord()).not.toContain(NAME)
  })

  it("is the pages people read, each with everything it needs to open", async () => {
    const worker = await ready()
    for (const address of KEPT) await worker.opened(address)
    const paths = await worker.caches.paths()
    expect(paths).toEqual(expect.arrayContaining(KEPT))
    expect(paths).toEqual(expect.arrayContaining(["/_next/static/css/app.css", "/_next/static/chunks/main.js", "/_next/static/chunks/bible/john/3/page.js"]))
    // Forty kilobytes for browsers that can't run any of this.
    expect(paths.join()).not.toContain("polyfills")
    worker.now(noSignal)
    for (const address of KEPT) expect(await words(await worker.open(address)), address).toBe(address)
  })

  it("has every file, even one whose name Next cut in two on its way here", async () => {
    const cut = `<script>self.__next_f.push([1,"static/media/gaba"])</script><script>self.__next_f.push([1,"rito-1a2b.woff2\\" static/chunks/8720-"])</script><script>self.__next_f.push([1,"c9ee.js"])</script>`
    const worker = await ready((path, init) => (path === "/study/the-vine/lead" ? page(path, cut) : site(path, init)))
    await worker.opened("/study/the-vine/lead")
    expect(await worker.caches.paths()).toEqual(expect.arrayContaining(["/study/the-vine/lead", "/_next/static/media/gabarito-1a2b.woff2", "/_next/static/chunks/8720-c9ee.js"]))
    expect(worker.asked.map(({ path }) => path)).not.toContain("/_next/static/chunks/8720-")
  })

  it("is asked for without cookies, so it can't have a person in it even if the page could", async () => {
    const worker = await ready(withPeople)
    expect(await words(await worker.open("/study"))).toBe(NAME)
    await worker.opened("/study")
    expect(worker.asked.at(-1) && worker.asked.filter(({ path }) => path === "/study").at(-1)!.init).toMatchObject({ credentials: "omit", redirect: "error" })
    worker.now(noSignal)
    expect(await words(await worker.open("/study"))).toBe("/study")
  })

  it("is the same page for a link to a verse, or one that Facebook added something to", async () => {
    const worker = await ready()
    await worker.opened("/bible/john/3?v=16")
    await worker.opened("/study/the-vine?fbclid=abc")
    expect((await worker.caches.paths()).filter((path) => path.includes("?"))).toEqual([])
    worker.now(noSignal)
    expect(await words(await worker.open("/bible/john/3?v=17-18"))).toBe("/bible/john/3")
    expect(await words(await worker.open("/study/the-vine"))).toBe("/study/the-vine")
  })

  it("isn't a page that couldn't load what it's about, or one with a file missing", async () => {
    const worker = await ready()
    await worker.opened("/study/the-vine")
    vi.advanceTimersByTime(60 * 60_000)
    worker.now((path, init) => (path === "/study/the-vine" ? page(path, `<p data-not-loaded="">We couldn't load it</p>`) : site(path, init)))
    await worker.opened("/study/the-vine")
    worker.now((path, init) => (path.includes("john") && path.endsWith(".js") ? "nothing" : site(path, init)))
    await worker.opened("/bible/john/3")
    worker.now(noSignal)
    expect(await words(await worker.open("/study/the-vine"))).toBe("/study/the-vine")
    expect(await worker.has("/bible/john/3")).toBe(false)
  })

  it("goes when the lesson was taken down", async () => {
    const worker = await ready()
    await worker.opened("/study/the-vine")
    vi.advanceTimersByTime(60 * 60_000)
    worker.now((path, init) => (path === "/study/the-vine" ? new Response("gone", { status: 404 }) : site(path, init)))
    await worker.opened("/study/the-vine")
    expect(await worker.has("/study/the-vine")).toBe(false)
  })

  it("is fetched again when it's opened later, but not every time someone goes back and forth", async () => {
    const worker = await ready()
    const times = () => worker.asked.filter(({ path, init }) => path === "/study/the-vine" && init.credentials === "omit").length
    await worker.opened("/study/the-vine")
    await worker.opened("/study/the-vine")
    expect(times()).toBe(1)
    vi.advanceTimersByTime(11 * 60_000)
    await worker.opened("/study/the-vine")
    expect(times()).toBe(2)
    // What every page needs came with the first one.
    expect(worker.asked.filter(({ path }) => path === "/_next/static/css/app.css")).toHaveLength(1)
  })

  it("isn't held on to forever by a phone whose clock is a year behind", async () => {
    const tomorrow = (path: string) => new Response(html(path), { headers: { Date: new Date(Date.now() + 365 * 24 * 60 * 60_000).toUTCString() } })
    const worker = await ready((path, init) => (path === "/study" ? tomorrow(path) : site(path, init)))
    await worker.opened("/study")
    worker.now((path, init) => (path === "/study" ? page(path, "What it says now") : site(path, init)))
    await worker.opened("/study")
    worker.now(noSignal)
    expect(await words(await worker.open("/study"))).toBe("What it says now")
  })

  it("is the last eighty pages, and only the files that those need", async () => {
    const worker = await ready()
    for (let n = 1; n <= 150; n++) await worker.opened(`/bible/psalms/${n}`)
    await worker.opened("/bible/genesis/1")
    const paths = await worker.caches.paths()
    const chapters = paths.filter((path) => path.startsWith("/bible/") && path !== "/bible/offline")
    expect(chapters).toHaveLength(80)
    expect(chapters[0]).toBe("/bible/psalms/72")
    expect(paths).toEqual(expect.arrayContaining(["/offline", "/bible/offline", "/_next/static/chunks/main.js", "/_next/static/chunks/offline/page.js"]))
    expect(paths.filter((path) => path.startsWith("/_next/")).length).toBeLessThanOrEqual(161)
    worker.now(noSignal)
    for (const file of ["/_next/static/chunks/main.js", "/_next/static/chunks/bible/psalms/72/page.js"]) {
      expect(await (await worker.get(file))!.text()).toBe(`code of ${file}`)
    }
  })
})

describe("with signal", () => {
  it("shows the page as it is now, not the copy", async () => {
    const worker = await ready()
    await worker.opened("/study")
    worker.now((path, init) => (path === "/study" ? page(path, "A new version") : site(path, init)))
    expect(await words(await worker.open("/study"))).toBe("A new version")
  })

  it("takes files with a hash in their name from the phone, and asks for them once", async () => {
    const worker = await ready()
    const file = "/_next/static/chunks/app/admin/page-1a2b.js"
    await worker.get(file)
    await worker.get(`${file}?dpl=dpl_123`)
    expect(worker.asked.filter(({ path }) => path.startsWith(file))).toHaveLength(1)
  })

  it("stays out of the way of everything else", async () => {
    const worker = await ready()
    for (const address of ["/api/admin/members", "/manifest.webmanifest", "/icon-192.png", "/calendar?event=1"]) {
      expect(await worker.get(address), address).toBeNull()
    }
    // A form that's sent, a download, and somebody else's address.
    expect(await worker.get("/api/attend/check-in", { method: "POST" })).toBeNull()
    expect(await worker.open("/api/admin/attendance/export?eventId=1")).toBeNull()
    expect(await worker.open("/calendar?event=1")).toBeNull()
    expect(await worker.get("https://example.com/photo.png")).toBeNull()
    expect(await worker.part("/me")).toBeNull()
  })

  it("shows every page even when the phone's own storage is broken", async () => {
    const worker = await ready()
    const broken = async () => {
      throw new DOMException("Internal error opening backing store", "UnknownError")
    }
    Object.assign(worker.caches, { open: broken, match: broken, has: broken, keys: broken })
    for (const address of ["/attend?event=1", "/", "/study", "/bible/john/3"]) expect(await words(await worker.open(address)), address).toBe(address.split("?")[0])
    expect(await words(await worker.part("/bible/john/3"))).toBe("/bible/john/3")
    expect(await (await worker.get("/_next/static/chunks/main.js"))!.text()).toContain("code of")
  })

  it("prefers the copy to a server that's down", async () => {
    const worker = await ready()
    await worker.opened("/study")
    worker.now((path) => new Response(`${path} is down`, { status: 503 }))
    expect(await words(await worker.open("/study"))).toBe("/study")
  })

  it("shows a page of our own when it's down and there's no copy, and that page knows why", async () => {
    const worker = await ready()
    worker.now((path) => new Response(`${path} is down`, { status: 503 }))
    const shown = (await worker.open("/me"))!
    expect(shown.status).toBe(503)
    const html = await shown.text()
    expect(html).toMatch(/^<html data-server-down>/)
    expect(html).toContain("/offline")
  })
})

describe("without signal", () => {
  it("says so in place of a page that isn't here, and never leaves it to the browser", async () => {
    const worker = await ready()
    worker.now(noSignal)
    for (const address of ["/", "/me", "/admin/checkin", "/attend?event=1", "/bible?q=love", "/study/the-way"]) {
      expect(await words(await worker.open(address)), address).toBe("/offline")
    }
    expect(await words(await worker.open("/bible/john/3"))).toBe("/bible/offline")
  })

  it("goes to the books when the search box was sent before the page was awake, and not to the browser's own error page", async () => {
    const worker = await ready()
    const search = () => worker.get("/bible/find", { method: "POST", mode: "navigate" })
    expect(await words(await search())).toBe("/bible/find")
    worker.now(noSignal)
    const answer = (await search())!
    expect([answer.status, new URL(answer.headers.get("Location")!).pathname]).toEqual([303, "/bible"])
  })

  it("opens a chapter from the whole Bible, for the books that have come so far", async () => {
    const worker = await ready()
    await (await worker.caches.open("ctj-bible")).put("/bible/data/bsb-1/john", new Response("{}"))
    worker.now(noSignal)
    expect(await worker.has("/bible/john/21")).toBe(true)
    expect(await words(await worker.open("/bible/john/21"))).toBe("/bible/offline")
    // 1 John ends the same way, and isn't John.
    expect(await worker.has("/bible/1-john/1")).toBe(false)
    expect(await worker.has("/bible?q=john")).toBe(false)
    // This one says that the worker is at work.
    expect(await worker.has("/offline")).toBe(true)
  })

  it("has the chapter in another Bible for whoever reads in a publisher's, whose words are never kept", async () => {
    const worker = await ready()
    await worker.opened("/bible/john/3/niv")
    await worker.opened("/bible/john/3/kjv")
    const paths = await worker.caches.paths()
    expect(paths).toContain("/bible/john/3/kjv")
    expect(paths.filter((path) => path.includes("niv"))).toEqual([])
    worker.now(noSignal)
    expect(await worker.has("/bible/john/4/niv")).toBe(false)
    await (await worker.caches.open("ctj-bible")).put("/bible/data/bsb-1/john", new Response("{}"))
    expect(await worker.has("/bible/john/4/niv")).toBe(true)
    expect(await worker.has("/bible/john/4/kjv")).toBe(true)
    expect(await words(await worker.open("/bible/john/4/niv"))).toBe("/bible/offline")
    // The one they opened, and not the same chapter in another Bible.
    expect(await words(await worker.open("/bible/john/3/kjv"))).toBe("/bible/john/3/kjv")
  })

  it("has a chapter that was read in another Bible, and knows the difference", async () => {
    const worker = await ready()
    await worker.opened("/bible/john/3")
    await worker.opened("/bible/mark/1/kjv")
    worker.now(noSignal)
    for (const address of ["/bible/john/3/kjv", "/bible/john/3/niv", "/bible/mark/1", "/bible/mark/1/niv"]) {
      expect(await worker.has(address), address).toBe(true)
      // Whoever picks another Bible for the chapter they're in would only get that one again.
      expect(await worker.has(address, true), address).toBe(false)
      expect(await words(await worker.open(address)), address).toBe("/bible/offline")
    }
    expect(await worker.has("/bible/john/3", true)).toBe(true)
    // John 30 isn't John 3.
    for (const address of ["/bible/john/30", "/bible/1-john/3/kjv", "/bible/mark/11/kjv"]) expect(await worker.has(address), address).toBe(false)
  })

  it("doesn't put ours in place of a publisher's that's only slow", async () => {
    const worker = await ready()
    await (await worker.caches.open("ctj-bible")).put("/bible/data/bsb-1/john", new Response("{}"))
    worker.now((path) => (path === "/icon-192.png" ? new Response("") : new Promise((resolve) => setTimeout(() => resolve(page(path)), 9_000))))
    let shown: string | undefined
    void worker.open("/bible/john/3/niv").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(8_900)
    expect(shown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(200)
    expect(shown).toBe("/bible/john/3/niv")
    // The same for the other one of ours.
    shown = undefined
    void worker.open("/bible/john/4/kjv").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(9_100)
    expect(shown).toBe("/bible/john/4/kjv")
  })

  it("doesn't keep chapters one by one on a phone that has them all, in that Bible", async () => {
    const worker = await ready()
    await (await worker.caches.open("ctj-bible")).put("/bible/data/bsb-1/john", new Response("{}"))
    await worker.opened("/bible/john/3")
    await worker.opened("/bible/john/3/kjv")
    await worker.opened("/bible/mark/3")
    const paths = await worker.caches.paths()
    expect(paths).toContain("/bible/mark/3")
    expect(paths).toContain("/bible/john/3/kjv")
    expect(paths).not.toContain("/bible/john/3")
  })

  it("makes Next ask for the whole page when only a part was wanted, if we have it", async () => {
    const worker = await ready()
    await worker.opened("/bible/john/3")
    worker.now(noSignal)
    expect((await worker.part("/bible/john/3"))!.type).toBe("error")
    // Nothing to show instead, so it fails the way it would have.
    await expect(worker.part("/bible/john/4")).rejects.toThrow("Failed to fetch")
  })
})

describe("on Wi-Fi with no internet behind it", () => {
  it("waits four seconds for a page that's on the phone, and hardly at all for the one after that", async () => {
    const worker = await ready()
    await worker.opened("/bible/john/3")
    await worker.opened("/bible/john/4")
    worker.now(() => "silence")
    let shown: string | undefined
    void worker.open("/bible/john/3").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(3_900)
    expect(shown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(200)
    expect(shown).toBe("/bible/john/3")

    void worker.open("/bible/john/4").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(500)
    expect(shown).toBe("/bible/john/4")
  })

  it("goes back to the network as soon as that answers again", async () => {
    const worker = await ready()
    await worker.opened("/study")
    worker.now(() => "silence")
    void worker.open("/study")
    await vi.advanceTimersByTimeAsync(5_000)
    worker.now((path, init) => (path === "/study" ? page(path, "A new version") : site(path, init)))
    await worker.open("/me")
    // Slow, but it's there.
    expect(await words(await worker.open("/study"))).toBe("A new version")
    await vi.advanceTimersByTimeAsync(10_000)
    worker.now(() => "silence")
    let shown: string | undefined
    void worker.open("/study").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(3_900)
    expect(shown).toBeUndefined()
  })

  it("says so within ten seconds when a page isn't here and nothing comes at all, and the next time within six", async () => {
    const worker = await ready()
    worker.now(() => "silence")
    let shown: string | undefined
    void worker.open("/").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(9_500)
    expect(shown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(shown).toBe("/offline")

    shown = undefined
    void worker.open("/me").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(5_500)
    expect(shown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(shown).toBe("/offline")
  })

  it("gives it a minute when it's only slow, because something tiny does come back", async () => {
    const worker = await ready()
    worker.now((path) => (path === "/icon-192.png" ? new Response() : "silence"))
    let shown: string | undefined
    void worker.open("/").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(59_500)
    expect(shown).toBeUndefined()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(shown).toBe("/offline")
  })

  it("opens a page in a full hall, where everything takes seven seconds", async () => {
    const worker = await ready()
    worker.now((path) => new Promise((resolve) => setTimeout(() => resolve(site(path, {}) as Response), 7_000)))
    let shown: string | undefined
    void worker.open("/attend").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(7_500)
    expect(shown).toBe("/attend")
  })

  it("gives the next page its time once an answer has come too late, and says that it came", async () => {
    const worker = await ready()
    worker.now((path) => new Promise((resolve) => setTimeout(() => resolve(site(path, {}) as Response), 14_000)))
    let shown: string | undefined
    void worker.open("/attend").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(10_500)
    expect(shown).toBe("/offline")
    await vi.advanceTimersByTimeAsync(4_000)
    expect(worker.heard).toEqual([{ answered: false }, { answered: true }])

    shown = undefined
    void worker.open("/attend").then(async (response) => (shown = await words(response)))
    await vi.advanceTimersByTimeAsync(14_500)
    expect(shown).toBe("/attend")
  })

  it("tells the pages that are open, so that a tap on what isn't here can say so at once", async () => {
    const worker = await ready()
    await worker.opened("/study")
    worker.now(() => "silence")
    void worker.open("/study")
    await vi.advanceTimersByTimeAsync(5_000)
    expect(worker.heard).toEqual([{ answered: false }])
    worker.now(site)
    await worker.open("/study")
    expect(worker.heard).toEqual([{ answered: false }, { answered: true }])
  })

  it("doesn't leave a tap waiting for a link that Next was looking at ahead of time", async () => {
    const worker = await ready()
    await worker.opened("/study/the-vine/lead")
    worker.now(() => "silence")
    let answer: Response | null = null
    void worker.part("/study/the-vine/lead", { "Next-Router-Prefetch": "1" }).then((response) => (answer = response))
    await vi.advanceTimersByTimeAsync(4_100)
    // Next then asks for the whole page, and that's here.
    expect(answer!.type).toBe("error")
  })
})

describe("putting a new one live", () => {
  it("only starts once the page for no signal is here", async () => {
    const worker = startWorker({ network: noSignal })
    await expect(worker.install()).rejects.toThrow("Failed to fetch")
  })

  it("throws away what an older one kept, and leaves the Bible that people asked for", async () => {
    const caches = new FakeCaches()
    for (const name of ["ctj-pages-0", "ctj-bible"]) await (await caches.open(name)).put("/bible/data/bsb-1/john", new Response("{}"))
    const worker = startWorker({ network: site, caches })
    await worker.install()
    await worker.activate()
    expect(await caches.keys()).toEqual(expect.arrayContaining(["ctj-bible", "ctj-pages-1", "ctj-files-1"]))
    expect(await caches.has("ctj-pages-0")).toBe(false)
    expect(worker.did).toEqual({ claimed: true, unregistered: false })
  })

  it("can be switched off for everyone, with one word", async () => {
    const before = await ready()
    await before.opened("/bible/john/3")
    await (await before.caches.open("ctj-bible")).put("/bible/data/bsb-1/john", new Response("{}"))

    const off = startWorker({ network: site, caches: before.caches, change: (code) => code.replace("const ON = true", "const ON = false") })
    await off.install()
    await off.activate()
    expect(await before.caches.keys()).toEqual([])
    expect(off.did).toEqual({ claimed: false, unregistered: true })
    expect(off.handles("fetch")).toBe(false)
    // Pages that are still open may go on telling it things.
    await off.opened("/bible/john/3")
    expect(await before.caches.keys()).toEqual([])
  })
})
