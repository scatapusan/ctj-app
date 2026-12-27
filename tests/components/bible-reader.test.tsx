// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { CarryOn } from "@/components/public/bible/carry-on"
import { Chapter } from "@/components/public/bible/chapter"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { Jump } from "@/components/public/bible/jump"
import { StayWithoutSignal } from "@/components/public/bible/stay-without-signal"
import { TextSize } from "@/components/public/bible/text-size"
import { Toaster } from "@/components/ui/toaster"
import { bookByCode } from "@/lib/bible/books"
import { chapterOf } from "@/lib/bible/chapter"
import { wholeChapter } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import { planBriefs } from "@/lib/studies/plans"

const john3 = wholeChapter(bookByCode("JHN"), 3)
const text = (await readChapter(bookByCode("JHN"), 3))!
const size = () => document.documentElement.style.getPropertyValue("--reading")
const verse = (n: number) => document.querySelector<HTMLElement>(`[data-verse="${n}"]`)!
const bar = () => screen.queryByRole("region", { name: /chosen$/ })
const markedVerses = () => [...document.querySelectorAll<HTMLElement>("[data-verse].bg-secondary")].map((one) => Number(one.dataset.verse))

let scrolledTo: string[]
/** The end of the chapter comes into view. */
let reachTheEnd: () => void

beforeEach(() => {
  scrolledTo = []
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(seen: (entries: { isIntersecting: boolean }[]) => void) {
        seen([{ isIntersecting: false }])
        reachTheEnd = () => seen([{ isIntersecting: true }])
      }
      observe() {}
      disconnect() {
        reachTheEnd = () => {}
      }
    },
  )
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    scrolledTo.push(this.dataset.verse ?? this.tagName)
  }
  window.history.replaceState(null, "", "/bible/john/3")
})
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  document.documentElement.removeAttribute("style")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("choosing verses", () => {
  it("takes a tap on the words or the number, and copies them ready to paste", async () => {
    const user = userEvent.setup()
    render(<Chapter here={john3} text={text} />)
    expect(bar()).toBeNull()
    await user.click(verse(16))
    await user.click(screen.getByRole("button", { name: "Verse 17" }))
    await user.click(verse(21))
    expect(bar()).toHaveTextContent("John 3:16-17, 21")
    expect(screen.getByRole("button", { name: "Verse 17" })).toHaveAttribute("aria-pressed", "true")

    await user.click(verse(17))
    await user.click(verse(21))
    await user.click(within(bar()!).getByRole("button", { name: "Copy" }))
    expect(await navigator.clipboard.readText()).toBe(
      '"For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life." John 3:16 (BSB)',
    )
    expect(await within(bar()!).findByText("Copied")).toBeInTheDocument()
    // What's on the clipboard isn't what's chosen anymore.
    await user.click(verse(17))
    expect(within(bar()!).queryByText("Copied")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Clear" }))
    expect(bar()).toBeNull()
  })

  it("goes by both numbers where a Bible tells two verses as one", async () => {
    const together = chapterOf({ chapters: [{ v: ["In the beginning.", "Two and three.", "", "The end."], w: { "2": 3 }, p: [1] }] }, 1)!
    const user = userEvent.setup()
    window.history.replaceState(null, "", "/bible/john/1/kjv?v=3")
    render(<ChapterPage here={wholeChapter(bookByCode("JHN"), 1)} text={together} version="kjv" />)
    expect(markedVerses()).toEqual([2])
    expect(scrolledTo).toEqual(["2"])
    expect(screen.queryByText(/There's no verse/)).toBeNull()
    await user.click(screen.getByRole("button", { name: "Verse 2-3" }))
    expect(bar()).toHaveTextContent("John 1:2-3")
    await user.click(verse(4))
    await user.click(within(bar()!).getByRole("button", { name: "Copy" }))
    expect(await navigator.clipboard.readText()).toBe('"Two and three. The end." John 1:2-4 (KJV)')
  })

  it("shares the words with a link that marks the same ones", async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal("navigator", Object.assign(Object.create(navigator), { share }))
    const user = userEvent.setup()
    render(<Chapter here={john3} text={text} />)
    await user.click(verse(16))
    await user.click(verse(18))
    await user.click(screen.getByRole("button", { name: "Share" }))
    const [words, link] = share.mock.calls[0][0].text.split("\n")
    expect(words).toMatch(/^"For God so loved .* … Whoever believes .*" John 3:16, 18 \(BSB\)$/)
    expect(link).toBe(`${window.location.origin}/bible/john/3?v=16,18`)
  })

  it("leaves words alone that someone is selecting the normal way", async () => {
    const user = userEvent.setup()
    render(<Chapter here={john3} text={text} />)
    vi.spyOn(window, "getSelection").mockReturnValue({ type: "Range" } as Selection)
    await user.click(verse(16))
    expect(bar()).toBeNull()
  })

  it("says so when it's too much for a picture, instead of failing to make one", async () => {
    const user = userEvent.setup()
    render(
      <>
        <Chapter here={john3} text={text} />
        <Toaster />
      </>,
    )
    for (const n of [16, 17, 18, 19]) await user.click(verse(n))
    await user.click(screen.getByRole("button", { name: "Picture" }))
    expect(await screen.findByText("That's too long for a picture")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("closes a picture with Escape and keeps the verses, and lets go of them with the next one", async () => {
    const user = userEvent.setup()
    render(<Chapter here={john3} text={text} />)
    await user.click(verse(16))
    await user.click(screen.getByRole("button", { name: "Picture" }))
    expect(await screen.findByRole("dialog", { name: "John 3:16" })).toBeInTheDocument()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(bar()).toHaveTextContent("John 3:16")
    await user.keyboard("{Escape}")
    expect(bar()).toBeNull()
  })
})

describe("a link to a verse", () => {
  it("marks what it's about and goes there, without choosing it", async () => {
    window.history.replaceState(null, "", "/bible/john/3?v=16-18")
    render(<Chapter here={john3} text={text} />)
    expect(markedVerses()).toEqual([16, 17, 18])
    expect(scrolledTo).toEqual(["16"])
    expect(bar()).toBeNull()
  })

  it("marks the rest of a chapter, and nothing for a verse that isn't there", () => {
    window.history.replaceState(null, "", "/bible/john/3?v=35-end")
    render(<Chapter here={john3} text={text} />)
    expect(markedVerses()).toEqual([35, 36])
    cleanup()
    scrolledTo = []
    window.history.replaceState(null, "", "/bible/john/3?v=99")
    render(<Chapter here={john3} text={text} />)
    expect(markedVerses()).toEqual([])
    expect(scrolledTo).toEqual([])
  })

  it("doesn't lose anyone's place, because looking something up isn't reading on", async () => {
    render(<Chapter here={john3} text={text} />)
    expect(localStorage.getItem("ctj-bible")).toBe("John 3")
    cleanup()
    window.history.replaceState(null, "", "/bible/genesis/1?v=1")
    render(<Chapter here={wholeChapter(bookByCode("GEN"), 1)} text={(await readChapter(bookByCode("GEN"), 1))!} />)
    expect(localStorage.getItem("ctj-bible")).toBe("John 3")
  })

  it("doesn't lose it to a whole chapter that an event is about either, even when they read all of it", async () => {
    localStorage.setItem("ctj-bible", "John 10")
    window.history.replaceState(null, "", "/bible/genesis/1?v=all")
    const genesis = <Chapter here={wholeChapter(bookByCode("GEN"), 1)} text={(await readChapter(bookByCode("GEN"), 1))!} />
    render(genesis)
    expect(markedVerses()).toEqual([])
    expect(localStorage.getItem("ctj-bible")).toBe("John 10")
    cleanup()
    // Whoever has no place yet begins here.
    localStorage.clear()
    render(genesis)
    reachTheEnd()
    expect(localStorage.getItem("ctj-bible")).toBe("Genesis 2")
  })

  it("keeps the next chapter for whoever got to the end of this one", async () => {
    render(<Chapter here={john3} text={text} />)
    reachTheEnd()
    expect(localStorage.getItem("ctj-bible")).toBe("John 4")
    cleanup()
    const last = wholeChapter(bookByCode("REV"), 22)
    render(<Chapter here={last} text={(await readChapter(bookByCode("REV"), 22))!} />)
    reachTheEnd()
    expect(localStorage.getItem("ctj-bible")).toBe("Revelation 22")
  })

  it("has every word in the page as it's sent, before any of our code runs", () => {
    const html = renderToString(<Chapter here={john3} text={text} />)
    const page = document.createElement("div")
    page.innerHTML = html
    page.querySelectorAll("script").forEach((one) => one.remove())
    for (const one of text.verses) expect(page.textContent).toContain(one.text)
  })
})

describe("what this phone keeps", () => {
  it("is where they were reading, for the Bible's own page", async () => {
    const { rerender } = render(<CarryOn plans={planBriefs} />)
    expect(screen.getByRole("link", { name: /New to the Bible\?/ })).toHaveAttribute("href", "/study/plans/start-here")
    localStorage.setItem("ctj-bible", "Psalm 23")
    act(() => void window.dispatchEvent(new Event("storage")))
    rerender(<CarryOn plans={planBriefs} />)
    expect(screen.getByRole("link", { name: /Carry on with Psalm 23/ })).toHaveAttribute("href", "/bible/psalms/23")
  })

  it("goes on with a plan that someone has begun, and has another one after the first", () => {
    const link = () => screen.getByRole("link")
    window.localStorage.setItem("ctj-plans", JSON.stringify({ "start-here": [1, 2] }))
    render(<CarryOn plans={planBriefs} />)
    expect(link()).toHaveAttribute("href", "/study/plans/start-here/3")
    expect(link()).toHaveTextContent(/Carry on with Start here.*Day 3 is next\./)
    cleanup()
    window.localStorage.setItem("ctj-plans", JSON.stringify({ "start-here": [1, 2, 3, 4, 5, 6, 7] }))
    render(<CarryOn plans={planBriefs} />)
    expect(link()).toHaveAttribute("href", "/study/plans/mark")
    expect(link()).not.toHaveTextContent("New to the Bible?")
  })

  it("is how big they like the words, four steps and no further", async () => {
    const user = userEvent.setup()
    render(<TextSize />)
    const [smaller, bigger] = ["Smaller text", "Bigger text"].map((name) => screen.getByRole("button", { name }))
    expect(size()).toBe("1.1875rem")
    for (let i = 0; i < 5; i++) await user.click(bigger)
    expect(size()).toBe("1.625rem")
    expect(bigger).toHaveAttribute("aria-disabled", "true")
    for (let i = 0; i < 5; i++) await user.click(smaller)
    expect(size()).toBe("1.0625rem")
    cleanup()
    document.documentElement.removeAttribute("style")
    render(<TextSize />)
    expect(size()).toBe("1.0625rem")
  })

  it("lasts until the page closes on a phone that refuses to keep anything", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("no", "SecurityError")
    })
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("no", "SecurityError")
    })
    const user = userEvent.setup()
    render(
      <>
        <TextSize />
        <Chapter here={john3} text={text} />
        <CarryOn plans={planBriefs} />
      </>,
    )
    await user.click(screen.getByRole("button", { name: "Bigger text" }))
    expect(size()).toBe("1.375rem")
    expect(screen.getByRole("link", { name: /Carry on with John 3/ })).toBeInTheDocument()
  })
})

describe("going to another chapter", () => {
  it("shows this book's chapters first, then every other book's", async () => {
    const user = userEvent.setup()
    render(<Jump here={john3} />)
    await user.click(screen.getByRole("button", { name: /John 3/ }))
    const sheet = await screen.findByRole("dialog", { name: "John" })
    expect(within(sheet).getAllByRole("link")).toHaveLength(21)
    expect(within(sheet).getByRole("link", { name: "3" })).toHaveAttribute("aria-current", "page")
    expect(within(sheet).getByRole("link", { name: "15" })).toHaveAttribute("href", "/bible/john/15")

    await user.click(within(sheet).getByRole("button", { name: "Another book" }))
    const books = await screen.findByRole("dialog", { name: "Choose a book" })
    expect(within(books).getAllByRole("link")).toHaveLength(66)
    // Nothing to choose in a book with one chapter.
    expect(within(books).getByRole("link", { name: "Obadiah" })).toHaveAttribute("href", "/bible/obadiah/1")
    await user.click(within(books).getByRole("link", { name: "Romans" }))
    expect(within(await screen.findByRole("dialog", { name: "Romans" })).getAllByRole("link")).toHaveLength(16)
  })
})

describe("without signal", () => {
  it("keeps the page someone is reading when they tap a link, and says why", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    const user = userEvent.setup()
    render(
      <StayWithoutSignal>
        <a href="https://example.com/">Another page</a>
        <Toaster />
      </StayWithoutSignal>,
    )
    let left = false
    const atTheEnd = (event: Event) => {
      left = !event.defaultPrevented
      event.preventDefault()
    }
    document.addEventListener("click", atTheEnd)
    await user.click(screen.getByRole("link"))
    expect(left).toBe(false)
    expect(await screen.findByText("No signal")).toBeInTheDocument()
    online.mockReturnValue(true)
    await user.click(screen.getByRole("link"))
    expect(left).toBe(true)
    document.removeEventListener("click", atTheEnd)
  })
})
