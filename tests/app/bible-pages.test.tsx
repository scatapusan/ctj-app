// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`)
  },
  permanentRedirect: (to: string) => {
    throw new Error(`redirected to ${to}`)
  },
  notFound: () => {
    throw new Error("not found")
  },
}))

/** The one cookie that the search reads, as Next has read it. */
const jar = vi.hoisted(() => ({ typed: undefined as string | undefined }))
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (name: string) => (name === "ctj_typed" && jar.typed ? { value: jar.typed } : undefined) }) }))

import BiblePage, { generateMetadata as bibleMetadata } from "@/app/bible/page"
import ChapterPage, { generateMetadata as chapterMetadata } from "@/app/bible/[book]/[chapter]/page"
import VersionPage, { generateMetadata as versionMetadata } from "@/app/bible/[book]/[chapter]/[version]/page"
import NivPage, { generateMetadata as nivMetadata } from "@/app/bible/[book]/[chapter]/niv/page"
import PlanPage, { generateStaticParams } from "@/app/study/plans/[slug]/page"
import PlanDayPage from "@/app/study/plans/[slug]/[day]/page"
import { PLANS } from "@/lib/studies/plans"

/** The pages, called the way Next does. */
const search = async (query: Record<string, string | string[]> = {}) => render(await BiblePage({ searchParams: Promise.resolve(query) }))
const chapter = async (book: string, number: string) => render(await ChapterPage({ params: Promise.resolve({ book, chapter: number }) }))
const day = async (slug: string, number: string) => render(await PlanDayPage({ params: Promise.resolve({ slug, day: number }) }))
/** The verses under one of the headings, by their names. */
const under = (heading: RegExp) =>
  [...screen.getByRole("heading", { name: heading }).closest("section")!.querySelectorAll("li a > :first-child")].map((one) => one.textContent)

beforeAll(() => {
  // Two things jsdom doesn't have.
  Element.prototype.scrollIntoView = () => {}
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    disconnect() {}
  })
})
afterEach(() => {
  cleanup()
  // Somebody's own words go out of the address, and then it's another one.
  window.history.replaceState(null, "", "/")
})

describe("finding something in the Bible", () => {
  it("goes straight to a passage, however it's typed", async () => {
    for (const [q, to] of [
      ["John 3:16", "/bible/john/3?v=16"],
      ["  jn 3 16 ", "/bible/john/3?v=16"],
      ["Juan 3:16-18", "/bible/john/3?v=16-18"],
      ["Psalm 139:1-6, 13-16", "/bible/psalms/139?v=1-6,13-16"],
      ["1 Cor 13", "/bible/1-corinthians/13?v=all"],
      ["Jude", "/bible/jude/1?v=all"],
      ["John chapter 3 verse 16", "/bible/john/3?v=16"],
      ["john 3 vs 16 to 18", "/bible/john/3?v=16-18"],
      ["1 ch 3:4", "/bible/1-chronicles/3?v=4"],
    ]) {
      await expect(search({ q }), q).rejects.toThrow(`redirected to ${to}`)
    }
  })

  it("forgives a slip in a book's name, and a colon that was left out", async () => {
    for (const [q, to] of [
      ["Phillipians 4:13", "/bible/philippians/4?v=13"],
      ["Isaih 40:31", "/bible/isaiah/40?v=31"],
      ["Jeremaih 29:11", "/bible/jeremiah/29?v=11"],
      ["Eclesiastes 3", "/bible/ecclesiastes/3?v=all"],
      ["Deutoronomy 6", "/bible/deuteronomy/6?v=all"],
      ["Jonh 3:16", "/bible/john/3?v=16"],
      ["Mathew 5 verse 3", "/bible/matthew/5?v=3"],
      ["1 Corinthans 13", "/bible/1-corinthians/13?v=all"],
      ["Judge 4:4", "/bible/judges/4?v=4"],
      ["john 316", "/bible/john/3?v=16"],
      ["psalm 231", "/bible/psalms/23?v=1"],
    ]) {
      await expect(search({ q }), q).rejects.toThrow(`redirected to ${to}`)
    }
    await search({ q: "Phillipians" })
    expect(screen.getByRole("list", { name: "Chapters of Philippians" })).toBeInTheDocument()
  })

  it("doesn't take a word for a book because it looks like one", async () => {
    for (const q of ["love 1", "peace", "12 disciples", "3 days", "hope and joy"]) {
      await search({ q })
      expect(screen.queryByRole("list", { name: /Chapters of/ }), q).toBeNull()
      cleanup()
    }
  })

  it("lists them when it's several places, or could be, with how each begins", async () => {
    await search({ q: "John 3:16; Romans 5:8" })
    const links = within(screen.getByRole("heading", { name: "Which one first?" }).parentElement!).getAllByRole("link")
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/bible/john/3?v=16", "/bible/romans/5?v=8"])
    expect(links[1]).toHaveTextContent("Romans 5:8But God proves His love for us in this: While we were still sinners, Christ died for us.")
    cleanup()
    // 1:11, or 11:1.
    await search({ q: "john 111" })
    expect(within(screen.getByRole("heading", { name: "Which one first?" }).parentElement!).getAllByRole("link")).toHaveLength(2)
  })

  it("says so when a chapter ends before the verse they typed", async () => {
    await search({ q: "John 3:99" })
    expect(screen.getByRole("heading", { name: "There's no such verse" })).toBeInTheDocument()
    const chapter = screen.getByRole("link", { name: /It ends at verse 36/ })
    expect(chapter).toHaveAttribute("href", "/bible/john/3?v=all")
    // This one is left out, and the chapter itself says why.
    await expect(search({ q: "Matthew 17:21" })).rejects.toThrow("redirected to /bible/matthew/17?v=21")
  })

  it("shows the chapters of a book that was only named, and the verses with that word", async () => {
    await search({ q: "mark" })
    const chapters = screen.getByRole("list", { name: "Chapters of Mark" })
    expect(within(chapters).getAllByRole("link")).toHaveLength(16)
    expect(screen.getByRole("heading", { name: /verses with “mark”/ })).toBeInTheDocument()
  })

  it("says how many chapters there are to someone who asks for one there isn't", async () => {
    await search({ q: "John 30:1" })
    expect(screen.getByRole("heading", { name: "John has 21 chapters" })).toBeInTheDocument()
    cleanup()
    await search({ q: "jude 2:1" })
    expect(screen.getByRole("heading", { name: "Jude has 1 chapter" })).toBeInTheDocument()
  })

  it("lists the verses, each one opening where it is, with the words marked", async () => {
    await search({ q: "living water" })
    expect(screen.getByRole("heading", { name: "14 verses with “living water”" })).toBeInTheDocument()
    const verse = screen.getByRole("link", { name: /^John 4:10/ })
    expect(verse).toHaveAttribute("href", "/bible/john/4?v=10")
    expect(verse.querySelector("mark")).toHaveTextContent("living water")
    // Nothing to narrow down.
    expect(screen.queryByRole("navigation", { name: "Where to look" })).toBeNull()
  })

  it("shows the first fifty of many, and lets them look in half of the Bible", async () => {
    await search({ q: "love" })
    expect(under(/verses with “love”/)).toHaveLength(50)
    expect(under(/verses with “love”/)[0]).toMatch(/^Genesis/)
    const later = screen.getByRole("link", { name: /New Testament/ })
    expect(later).toHaveAttribute("href", "/bible?q=love&in=new")
    cleanup()
    await search({ q: "love", in: "new" })
    expect(under(/verses with “love”/)[0]).toMatch(/^Matthew/)
    expect(screen.getByRole("link", { name: /New Testament/ })).toHaveAttribute("aria-current", "page")
  })

  it("offers the closest when a verse is remembered from another Bible", async () => {
    await search({ q: "soar on wings like eagles" })
    expect(screen.getByRole("heading", { name: "No verse has all of those words" })).toBeInTheDocument()
    expect(under(/No verse has all/)[0]).toBe("Isaiah 40:31")
  })

  it("is kind when there's nothing, and says what to try", async () => {
    await search({ q: "wifi password" })
    expect(screen.getByRole("heading", { name: "Nothing with “wifi password”" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "hope" })).toHaveAttribute("href", "/bible?q=hope")
  })

  it("has the numbers first for somebody who types what hurts, and nothing awful in sight", async () => {
    for (const q of ["suicide", "gusto ko na mamatay", "i want to die", "rape", "abuse", "sinasaktan ako ni papa"]) {
      await search({ q })
      expect(screen.getByRole("heading", { name: "Is this about you?" }), q).toBeInTheDocument()
      expect(screen.getAllByRole("link", { name: "911" }).length, q).toBeGreaterThan(0)
      expect(screen.getByRole("link", { name: "Tell our leaders, without your name" })).toHaveAttribute("href", "/pray")
      expect(screen.getByRole("link", { name: "Psalms for hard days" })).toHaveAttribute("href", "/study/plans/psalms-for-hard-days")
      expect(document.body, q).not.toHaveTextContent(/Check the spelling|These come close/)
      // Whoever only looks for the word can open what there is.
      for (const verses of document.querySelectorAll("details")) expect(verses.open).toBe(false)
      cleanup()
    }
    for (const q of ["do not be afraid", "thou shalt not kill", "love", "death", "Job 3"]) {
      await search({ q }).catch(() => {})
      expect(screen.queryByRole("heading", { name: "Is this about you?" }), q).toBeNull()
      cleanup()
    }
  })

  it("leaves what hurts out of the title and the address: whoever has the phone next can read those", async () => {
    const title = async (query: Record<string, string>) => (await bibleMetadata({ searchParams: Promise.resolve(query) })).title
    expect(await title({ q: "love" })).toBe("“love” in the Bible")
    expect(await title({ q: "gusto ko na mamatay" })).toBe("Bible")
    jar.typed = "k3f9.gusto ko na mamatay"
    expect(await title({ q: "", own: "k3f9" })).toBe("Bible")
    await search({ q: "", own: "k3f9" })
    expect(screen.getByRole("heading", { name: "Is this about you?" })).toBeInTheDocument()
    expect(screen.getByRole("searchbox")).toHaveValue("gusto ko na mamatay")
    cleanup()
    // Later, out of the phone's history, it's only the Bible.
    for (const typed of [undefined, "k3fa.love"]) {
      jar.typed = typed
      await search({ q: "", own: "k3f9" })
      expect(screen.getByRole("heading", { level: 1 }), typed).toHaveTextContent("Bible")
      expect(screen.queryByText("Is this about you?"), typed).toBeNull()
      cleanup()
    }
    jar.typed = undefined
    // From an old link. The second one is only known once it has been looked up.
    for (const q of ["gusto ko na mamatay", "dipressed"]) {
      window.history.replaceState(null, "", `/bible?q=${encodeURIComponent(q)}`)
      await search({ q })
      expect(window.location.search, q).toMatch(/^\?q=&own=[a-z0-9]+$/)
      cleanup()
    }
    window.history.replaceState(null, "", "/bible?q=love")
    await search({ q: "love" })
    expect(window.location.search).toBe("?q=love")
    window.history.replaceState(null, "", "/")
  })

  it("shows what comforts under the numbers, and not the story with that word in it", async () => {
    for (const q of ["depression", "rape", "what does the bible say about rape", "pregnant", "suicide"]) {
      await search({ q })
      const page = screen.getByRole("main").textContent!
      const [numbers, verse] = ["Is this about you?", "About “"].map((words) => page.indexOf(words))
      expect(verse, q).toBeGreaterThan(numbers)
      expect(numbers, q).toBeGreaterThan(-1)
      expect(under(/^About/).length, q).toBeGreaterThan(2)
      expect(document.querySelector("details"), q).toBeNull()
      expect(document.body, q).not.toHaveTextContent(/Judges|mildew/)
      cleanup()
    }
  })

  it("opens the verses for Easter, and not Esther", async () => {
    await search({ q: "Easter" })
    expect(under(/^About “Easter”/)).toEqual(["Luke 24:6", "1 Corinthians 15:20", "John 11:25"])
    expect(screen.queryByRole("list", { name: /Chapters of/ })).toBeNull()
    cleanup()
    await search({ q: "easterr" })
    expect(under(/^About “easter”/)).toHaveLength(3)
    expect(screen.queryByRole("list", { name: /Chapters of/ })).toBeNull()
    cleanup()
    // Children, laughter and a boss aren't books either.
    for (const q of ["mga bata", "tawa", "kahinaan", "malakas", "tita", "amo", "bilanggo", "romance", "jose", "debut"]) {
      await search({ q })
      expect(screen.queryByRole("list", { name: /Chapters of/ }), q).toBeNull()
      cleanup()
    }
  })

  it("says how many psalms there are to someone who asks for one more", async () => {
    await search({ q: "psalm 151" })
    expect(screen.getByRole("heading", { name: "Psalms has 150 chapters" })).toBeInTheDocument()
  })

  it("asks if they meant another word, and leaves it to them", async () => {
    await search({ q: "sleepover" })
    expect(screen.getByRole("heading", { name: "Nothing with “sleepover”" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Did you mean “sleeper”?" })).toHaveAttribute("href", "/bible?q=sleeper")
    cleanup()
    await search({ q: "the lord is my shepard" })
    expect(screen.getByRole("link", { name: "Did you mean “the lord is my shepherd”?" })).toBeInTheDocument()
    cleanup()
    await search({ q: "forgivness" })
    expect(screen.queryByRole("link", { name: /Did you mean/ })).toBeNull()
    expect(screen.getByRole("heading", { name: "About “forgiveness”" })).toBeInTheDocument()
  })

  it("can't be broken by what's in the address", async () => {
    for (const q of ["<script>alert(1)</script>", "%", "((((", "a".repeat(5000), ["love", "hope"]]) {
      await search({ q })
      expect(screen.getByRole("searchbox")).toBeInTheDocument()
      expect(document.querySelector("main script")).toBeNull()
      cleanup()
    }
    await search({ q: "love", in: "elsewhere" })
    expect(within(screen.getByRole("navigation", { name: "Where to look" })).getByRole("link", { name: /^All/ })).toHaveAttribute("aria-current", "page")
  })

  it("has every book when nothing was asked, as links that work without our code", async () => {
    await search()
    for (const [name, href] of [
      ["Matthew", "/bible/matthew/1"],
      ["Song of Solomon", "/bible/song-of-solomon/1"],
      ["3 John", "/bible/3-john/1"],
    ]) {
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href)
    }
    const names = within(screen.getByRole("main")).getAllByRole("listitem").map((item) => item.textContent)
    expect(names.indexOf("Matthew")).toBeLessThan(names.indexOf("Genesis"))
    expect(new Set(names).size).toBe(66)
    const form = screen.getByRole("search")
    expect(form).toHaveAttribute("action", "/bible/find")
    expect(within(form).getByRole("searchbox")).toHaveAttribute("name", "q")
    expect((await bibleMetadata({ searchParams: Promise.resolve({}) })).title).toBe("Bible")
  })
})

describe("a chapter", () => {
  it("has its words, the way on, and the same chapter in the Bibles people own", async () => {
    await chapter("john", "3")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/^John 3/)
    expect(screen.getByRole("main")).toHaveTextContent("For God so loved the world")
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4")
    expect(screen.getByRole("link", { name: "Previous: John 2" })).toHaveAttribute("href", "/bible/john/2")
    fireEvent.click(screen.getByRole("button", { name: "Read it in another Bible" }))
    const sheet = within(await screen.findByRole("dialog", { name: "Which Bible?" }))
    expect(sheet.getByRole("link", { name: /^BSB Berean Standard Bible/ })).toHaveAttribute("aria-current", "true")
    expect(sheet.getByRole("link", { name: /^KJV King James Version/ })).toHaveAttribute("href", "/bible/john/3/kjv")
    expect(sheet.getByRole("link", { name: /^NIV New International Version/ })).toHaveAttribute("href", "https://www.bible.com/bible/111/JHN.3.NIV")
    expect(sheet.getByRole("link", { name: /^MBB Magandang Balita Biblia/ })).toHaveAttribute("href", "https://www.bible.com/bible/144/JHN.3.MBB05")
    // Whoever looks for the Tagalog one needn't scroll past all the English ones.
    const names = (title: string) => within(sheet.getByRole("region", { name: title })).getAllByRole("link").map((link) => link.textContent!.slice(0, 4).trim())
    expect(names("In the app")).toEqual(["BSB", "KJV", "ASND"])
    expect(names("On YouVersion")).toEqual(expect.arrayContaining(["NIV", "NLT", "ESV", "MBB"]))
    expect(screen.queryByText(/There's no verse/)).toBeNull()
  })

  it("is the same in another one of our Bibles, and goes on in that one", async () => {
    const inThe = (version: string) => ({ params: Promise.resolve({ book: "john", chapter: "3", version }) })
    render(await VersionPage(inThe("kjv")))
    expect(screen.getByRole("main")).toHaveTextContent("whosoever believeth in him")
    expect(screen.getByRole("button", { name: /^Bible: ?KJV$/ })).toBeInTheDocument()
    expect(screen.getByText(/^King James Version \(KJV\)\. Free for everyone\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4/kjv")
    expect((await versionMetadata(inThe("kjv"))).title).toBe("John 3 (KJV)")
    await expect(VersionPage(inThe("bsb"))).rejects.toThrow("redirected to /bible/john/3")
    for (const odd of ["niv", "nope", "../x"]) await expect(VersionPage(inThe(odd)), odd).rejects.toThrow("not found")
  })

  it("is there in Tagalog, with the notice that Biblica asks for", async () => {
    const inTagalog = (book: string, chapter: string) => ({ params: Promise.resolve({ book, chapter, version: "asnd" }) })
    render(await VersionPage(inTagalog("john", "3")))
    const words = screen.getByText(/kamahal ng Diyos ang sanlibutan/).closest("[lang]")!
    // The phone reads it out as Tagalog, and the page around it as English.
    expect(words).toHaveAttribute("lang", "fil")
    expect(words).not.toHaveTextContent("Tap a verse")
    expect(screen.getByText(/^Ang Salita ng Diyos \(ASND\)\. Free for everyone\./)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "CC BY-SA 4.0" })).toHaveAttribute("href", "https://creativecommons.org/licenses/by-sa/4.0")
    const about = screen.getByText("About this text").closest("details")!
    for (const words of [
      "Biblica® Open Ang Salita ng Diyos™Karapatang-sipi © 2009, 2011, 2014, 2025 ng Biblica, Inc.",
      "Biblica® Open Tagalog Contemporary Bible™Copyright © 2009, 2011, 2014, 2025 by Biblica, Inc.",
      "“Biblica” is a trademark registered in the United States Patent and Trademark Office by Biblica, Inc. Used with permission.",
      "Ang “Biblica” ay ang tatak-pangkalakal na nakarehistro sa Biblica, Inc. sa United States Patent at Trademark Office. Ginamit nang may pahintulot.",
      "The original work by Biblica, Inc. is available for free at www.biblica.com and open.bible.",
    ]) expect(about).toHaveTextContent(words)
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4/asnd")
    expect((await versionMetadata(inTagalog("john", "3"))).title).toBe("John 3 (ASND)")
    expect(screen.queryByText(/\[brackets\]/)).toBeNull()
    cleanup()
    render(await VersionPage(inTagalog("matthew", "17")))
    expect(screen.getByText("The words in [brackets] aren't in every old copy of the Bible.")).toBeInTheDocument()
  })

  it("opens on YouVersion when it's a publisher's and the church has no key, and never gets into a search engine", async () => {
    const props = { params: Promise.resolve({ book: "john", chapter: "3" }), searchParams: Promise.resolve({}) }
    render(await NivPage(props))
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("John 3 in the NIV")
    expect(screen.getByRole("link", { name: "Open the NIV" })).toHaveAttribute("href", "https://www.bible.com/bible/111/JHN.3.NIV")
    expect(screen.getByRole("link", { name: "Read it here in the BSB" })).toHaveAttribute("href", "/bible/john/3?v=all")
    expect(await nivMetadata(props)).toMatchObject({ robots: { index: false, follow: false } })
    // They read on in that one. In the NIV, every next chapter would only be this page again.
    window.localStorage.setItem("ctj-bible-in", "niv")
    fireEvent.click(screen.getByRole("link", { name: "Read it here in the BSB" }))
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("bsb")
    window.localStorage.clear()
    await expect(NivPage({ ...props, params: Promise.resolve({ book: "john", chapter: "22" }) })).rejects.toThrow("not found")
    cleanup()
    render(await NivPage({ ...props, searchParams: Promise.resolve({ v: "16-18,36" }) }))
    expect(screen.getByRole("link", { name: "Open the NIV" })).toHaveAttribute("href", "https://www.bible.com/bible/111/JHN.3.16-18.NIV")
    expect(screen.getByRole("link", { name: "Read it here in the BSB" })).toHaveAttribute("href", "/bible/john/3?v=16-18")
    for (const v of ["", "x", "99", "<b>"]) {
      cleanup()
      render(await NivPage({ ...props, searchParams: Promise.resolve({ v }) }))
      expect(screen.getByRole("link", { name: "Read it here in the BSB" }).getAttribute("href"), v).toMatch(/^\/bible\/john\/3\?v=(all|99)$/)
    }
  })

  it("is in the Bible somebody names, or the one they read in", async () => {
    await expect(search({ q: "John 3:16 KJV" })).rejects.toThrow("redirected to /bible/john/3/kjv?v=16")
    await expect(search({ q: "John 3:16", bible: "kjv" })).rejects.toThrow("redirected to /bible/john/3/kjv?v=16")
    await expect(search({ q: "Juan 3:16 sa Tagalog" })).rejects.toThrow("redirected to /bible/john/3/asnd?v=16")
    await expect(search({ q: "John 3:16", bible: "something" })).rejects.toThrow("redirected to /bible/john/3?v=16")
  })

  it("stays in the one they named when there's one more tap to make", async () => {
    const links = () => within(screen.getByRole("main")).getAllByRole("link").map((link) => link.getAttribute("href")!).filter((href) => /^\/bible\/./.test(href))
    for (const [q, first] of [
      ["psalms kjv", "/bible/psalms/1/kjv"],
      ["corinthians 13 kjv", "/bible/1-corinthians/13/kjv?v=all"],
      ["john 3:99 kjv", "/bible/john/3/kjv?v=all"],
      ["faith kjv", "/bible/hebrews/11/kjv?v=1"],
    ]) {
      await search({ q })
      expect(links()[0], q).toBe(first)
      expect(links().filter((href) => !/\/kjv(\?|$)/.test(href)), q).toEqual([])
      cleanup()
    }
    // Only this once. The phone still reads in its own.
    await search({ q: "psalms" })
    expect(links()[0]).toBe("/bible/psalms/1")
  })

  it("says where it opens in a Bible that isn't here, and has it in ours as well", async () => {
    for (const [q, name, href] of [
      ["john 3:16 niv", "Open the NIV", "https://www.bible.com/bible/111/JHN.3.16.NIV"],
      ["Juan 3:16 Magandang Balita", "Open the MBB", "https://www.bible.com/bible/144/JHN.3.16.MBB05"],
    ]) {
      await search({ q, bible: "kjv" })
      expect(screen.getByRole("link", { name })).toHaveAttribute("href", href)
      expect(screen.getByRole("link", { name: "Read it here in the KJV" })).toHaveAttribute("href", "/bible/john/3/kjv?v=16")
      cleanup()
    }
  })

  it("isn't told to check the spelling, whoever only types the name of a Bible", async () => {
    window.localStorage.clear()
    await search({ q: "niv" })
    expect(screen.getByRole("heading", { name: "New International Version" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open the NIV" })).toHaveAttribute("href", "https://www.bible.com/bible/111/JHN.1.NIV")
    cleanup()
    await search({ q: "magandang balita biblia" })
    expect(screen.getByRole("heading", { name: "Magandang Balita Biblia" })).toBeInTheDocument()
    cleanup()
    await search({ q: "bible tagalog" })
    expect(screen.getByRole("heading", { name: "Ang Salita ng Diyos" })).toBeInTheDocument()
    fireEvent.click(screen.getByRole("link", { name: "Read the ASND" }))
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("asnd")
    window.localStorage.clear()
    cleanup()
    await search({ q: "king james version" })
    fireEvent.click(screen.getByRole("link", { name: "Read the KJV" }))
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("kjv")
    window.localStorage.clear()
  })

  it("is found in Tagalog when that's how they type, and opens in the Tagalog Bible", async () => {
    await search({ q: "wag kang matakot" })
    expect(screen.getByText(/^In Tagalog, from/)).toHaveTextContent("In Tagalog, from Ang Salita ng Diyos.")
    expect(under(/^Is it one of these/)).toEqual(["Joshua 1:9", "Isaiah 41:10"])
    const [first] = screen.getAllByRole("link", { name: /^Joshua 1:9/ })
    expect(first).toHaveAttribute("href", "/bible/joshua/1/asnd?v=9")
    expect(first.querySelector("[lang=fil] mark")).toHaveTextContent("Huwag kang matakot")
    cleanup()
    // In English nothing says so.
    await search({ q: "do not be afraid" })
    expect(screen.queryByText(/^In Tagalog/)).toBeNull()
    cleanup()
    // Whoever reads in Tagalog, and types what both have.
    await search({ q: "Abraham", bible: "asnd" })
    expect(screen.getAllByRole("heading", { level: 2 })[0]).toHaveTextContent(/^In Tagalog$/)
  })

  it("is found in the King James when the Berean Bible has the word, too, but somewhere else", async () => {
    await search({ q: "charity" })
    const headings = () => screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)
    expect(headings()).toEqual(["1 verse with “charity”", "In the King James Version"])
    cleanup()
    // Whoever reads in the King James wants to see that one first.
    await search({ q: "charity", bible: "kjv" })
    expect(headings()).toEqual(["In the King James Version", "1 verse with “charity”"])
    cleanup()
    await search({ q: "Zacchaeus" })
    expect(headings().join()).not.toContain("King James")
    cleanup()
    await search({ q: "holy ghost kjv" })
    expect(headings()).toEqual(["In the King James Version"])
  })

  it("has the menu with every Bible on its first page", async () => {
    await search()
    fireEvent.click(screen.getByRole("button", { name: /^Bible: ?BSB$/ }))
    const sheet = within(await screen.findByRole("dialog", { name: "Which Bible?" }))
    fireEvent.click(sheet.getByRole("button", { name: /^KJV King James Version/ }))
    expect(screen.getByRole("button", { name: /^Bible: ?KJV$/ })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Matthew" })).toHaveAttribute("href", "/bible/matthew/1/kjv")
    window.localStorage.clear()
  })

  it("says so at the top when a link is about a verse that this Bible doesn't have", async () => {
    window.history.replaceState(null, "", "/bible/matthew/17?v=21")
    await chapter("matthew", "17")
    expect(screen.getByRole("status")).toHaveTextContent("There's no verse 21 in the BSB. The oldest copies of the Bible don't have it. Read it in the King James")
    expect(screen.getByRole("link", { name: "Read it in the King James" })).toHaveAttribute("href", "/bible/matthew/17/kjv?v=21")
    cleanup()
    window.history.replaceState(null, "", "/bible/john/3?v=99")
    await chapter("john", "3")
    expect(screen.getByRole("status")).toHaveTextContent("John 3 ends at verse 36.")
    window.history.replaceState(null, "", "/")
    cleanup()
    await search({ q: "Matthew 17:21; John 3:16" })
    expect(screen.getByRole("link", { name: /^Matthew 17:21/ })).toHaveTextContent("The oldest copies of the Bible don't have this verse.")
  })

  it("is found by the King James's words, too", async () => {
    await search({ q: "thy word is a lamp unto my feet" })
    const section = within(screen.getByRole("heading", { name: "In the King James Version" }).closest("section")!)
    const verse = section.getByRole("link", { name: /^Psalm 119:105/ })
    expect(verse).toHaveAttribute("href", "/bible/psalms/119/kjv?v=105")
    expect(verse.querySelector("mark")).toHaveTextContent(/^Thy word is a lamp unto my feet$/)
    cleanup()
    // Nothing is wrong with how they spelled it, and what only comes close would be in the way.
    await search({ q: "charity suffereth long" })
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["In the King James Version"])
    expect(document.querySelector("main mark")).toHaveTextContent(/^Charity suffereth long$/)
    cleanup()
    // Asked the way people ask Google.
    for (const [asked, verse] of [["charity suffereth long bible verse", "1 Corinthians 13:4"], ["what is propitiation", "Romans 3:25"], ["what is propitiation in the bible", "Romans 3:25"], ["What is the meaning of propitiation in the Bible?", "Romans 3:25"], ["bible verse about the holy ghost", "Matthew 1:18"]]) {
      await search({ q: asked })
      const found = within(screen.getByRole("heading", { name: "In the King James Version" }).closest("section")!)
      expect(found.getAllByRole("link")[0], asked).toHaveTextContent(new RegExp(`^${verse}`))
      cleanup()
    }
    // The laws about it come after Ruth and the others.
    await search({ q: "thy mother" })
    const mothers = within(screen.getByRole("heading", { name: "In the King James Version" }).closest("section")!).getAllByRole("link")
    expect(mothers.map((link) => link.textContent).join()).not.toMatch(/Leviticus 18|Leviticus 20/)
    cleanup()
    await search({ q: "verily" })
    expect(screen.getByText(/^Here are the first 10 of \d+\. Add a word to find fewer\.$/)).toBeInTheDocument()
  })

  it("shows a publisher's words here once the church has a key, says whose they are, and makes no pictures of them", async () => {
    vi.stubEnv("YOUVERSION_APP_KEY", "church-key")
    const words = `<div class="p">${Array.from({ length: 36 }, (_, i) => `<span class="yv-v" v="${i + 1}"></span><span class="yv-vlbl">${i + 1}</span>There was a Pharisee. `).join("")}</div>`
    vi.stubGlobal("fetch", async (url: string) => Response.json(url.includes("/passages/") ? { content: words } : { copyright: "Holy Bible, New International Version®, NIV® Copyright ©2011 by Biblica, Inc.®" }))
    render(await NivPage({ params: Promise.resolve({ book: "john", chapter: "3" }), searchParams: Promise.resolve({}) }))
    vi.unstubAllEnvs()
    expect(screen.getByRole("main")).toHaveTextContent("There was a Pharisee.")
    expect(screen.getByText(/Copyright ©2011 by Biblica/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "YouVersion" })).toHaveAttribute("href", "https://www.youversion.com")
    expect(screen.getByRole("link", { name: "Next: John 4" })).toHaveAttribute("href", "/bible/john/4/niv")
    fireEvent.click(screen.getByRole("button", { name: "Verse 1" }))
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Picture" })).toBeNull()
    expect(screen.getByText("Tap a verse to copy it or share it.")).toBeInTheDocument()
  })

  it("goes on into the next book, and ends where the Bible does", async () => {
    await chapter("malachi", "4")
    expect(screen.getByRole("link", { name: "Next: Matthew 1" })).toBeInTheDocument()
    cleanup()
    await chapter("revelation", "22")
    expect(screen.queryByRole("link", { name: /^Next/ })).toBeNull()
    cleanup()
    await chapter("genesis", "1")
    expect(screen.queryByRole("link", { name: /^Previous/ })).toBeNull()
  })

  it("says why a number is skipped", async () => {
    await chapter("matthew", "17")
    expect(screen.getByText(/There's no verse 21 here\. The oldest copies of the Bible don't have it\./)).toBeInTheDocument()
    cleanup()
    await chapter("mark", "9")
    expect(screen.getByText(/There are no verses 44 and 46 here\. The oldest copies of the Bible don't have them\./)).toBeInTheDocument()
  })

  it("isn't there when it isn't in the Bible", async () => {
    for (const [book, number] of [["john", "22"], ["john", "0"], ["john", "03"], ["john", "x"], ["hezekiah", "1"], ["John", "3"], ["constructor", "1"]]) {
      await expect(chapter(book, number), `${book} ${number}`).rejects.toThrow("not found")
      expect(await chapterMetadata({ params: Promise.resolve({ book, chapter: number }) })).toEqual({})
    }
  })

  it("has a preview for the group chat with its first words, cut between two of them", async () => {
    const { title, description, openGraph } = await chapterMetadata({ params: Promise.resolve({ book: "john", chapter: "15" }) })
    expect(title).toBe("John 15")
    expect(description).toMatch(/^“I am the true vine.*\w…$/)
    expect(description!.length).toBeLessThanOrEqual(161)
    expect(openGraph).toMatchObject({ title, description })
  })
})

describe("a reading plan's pages", () => {
  it("say where to get help beside the psalms for hard days, and nowhere else", async () => {
    for (const { slug, hard } of PLANS) {
      render(await PlanPage({ params: Promise.resolve({ slug }) }))
      expect(screen.queryAllByRole("link", { name: "911" }), slug).toHaveLength(hard ? 1 : 0)
      cleanup()
      await day(slug, "1")
      const way = screen.queryByRole("link", { name: "Here's where to get help" })
      if (hard) expect(way).toHaveAttribute("href", `/study/plans/${slug}#help`)
      else expect(way, slug).toBeNull()
      cleanup()
    }
    expect(PLANS.filter(({ hard }) => hard).map(({ slug }) => slug)).toEqual(["psalms-for-hard-days"])
  })

  it("are there for every plan and every day, and nothing else", async () => {
    expect(generateStaticParams()).toHaveLength(PLANS.length)
    for (const { slug, title, days } of PLANS) {
      render(await PlanPage({ params: Promise.resolve({ slug }) }))
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title)
      expect(screen.getAllByRole("checkbox")).toHaveLength(days.length)
      cleanup()
      for (const number of ["0", String(days.length + 1), "01", "x"]) await expect(day(slug, number), `${slug} ${number}`).rejects.toThrow("not found")
    }
    await expect(day("nothing", "1")).rejects.toThrow("not found")
  })

  it("have the passage itself, the question under it, and the button after that", async () => {
    await day("start-here", "3")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Psalm 23")
    const page = document.querySelector("main")!.textContent!
    const order = ["The LORD is my shepherd", "Which line do you need the most right now?", "I've read this"].map((words) => page.indexOf(words))
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(order[0]).toBeGreaterThan(0)
  })

  it("show a reading with a gap in it, or over two chapters", async () => {
    await day("psalms-for-hard-days", "7")
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Psalm 55:1-8; 55:16-22")
    const numbers = [...document.querySelectorAll<HTMLElement>("[data-verse]")].map((one) => Number(one.dataset.verse))
    expect(numbers).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 16, 17, 18, 19, 20, 21, 22])
    expect(screen.getByText("Go on at verse 16")).toBeInTheDocument()
    expect(screen.queryByText(/^Chapter/)).toBeNull()
    cleanup()
    await day("the-big-story", "1")
    expect(screen.getByText("Chapter 2")).toBeInTheDocument()
  })
})
