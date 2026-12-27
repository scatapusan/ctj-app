// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ChapterPage } from "@/components/public/bible/chapter-page"
import { bookByCode } from "@/lib/bible/books"
import { goOnFromHere } from "@/lib/bible/go-on-from"
import { wholeChapter } from "@/lib/bible/refs"
import { readChapter } from "@/lib/bible/text"
import type { OurVersion } from "@/lib/bible/versions"

const john = bookByCode("JHN")
const open = async (version: OurVersion) => {
  window.history.replaceState(null, "", version === "bsb" ? "/bible/john/6" : `/bible/john/6/${version}`)
  render(<ChapterPage here={wholeChapter(john, 6)} text={(await readChapter(john, 6, version))!} version={version} />)
}
const menu = async () => {
  await userEvent.click(screen.getByRole("button", { name: /^Bible: ?/ }))
  return within(await screen.findByRole("dialog", { name: "Which Bible?" }))
}

let scrolledTo: (string | undefined)[]
/** Where a tap would have taken them. */
let went: string[]
/** Verse 1 is this far down, and each of them is 100 high. */
let top = 200
/** How high the bar with the chapter's name is. */
let bar = 56
const followed = (event: MouseEvent) => {
  const link = (event.target as Element).closest("a")
  if (link && !event.defaultPrevented) went.push(link.getAttribute("href")!)
  event.preventDefault()
}

beforeEach(() => {
  ;[scrolledTo, went, top, bar] = [[], [], 200, 56]
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    disconnect() {}
  })
  Element.prototype.scrollIntoView = function (this: HTMLElement) {
    scrolledTo.push(this.dataset.verse)
  }
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const at = top + 100 * (Number(this.dataset.verse ?? 1) - 1)
    return { top: at, bottom: at + 100 } as DOMRect
  })
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.hasAttribute("data-top-bar") ? bar : 0
  })
  window.addEventListener("click", followed)
})
afterEach(() => {
  cleanup()
  window.removeEventListener("click", followed)
  window.localStorage.clear()
  window.sessionStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("choosing another Bible", () => {
  it("goes on at the verse they're at, and keeps the choice", async () => {
    await open("bsb")
    // Verse 47 is the first one that isn't under the bar.
    top = 120 - 46 * 100
    vi.stubGlobal("scrollY", 4600)
    await userEvent.click((await menu()).getByRole("link", { name: /^KJV/ }))
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("kjv")
    // It stays until the next page is there, and says that it's on its way.
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    cleanup()
    scrolledTo = []
    await open("kjv")
    expect(scrolledTo).toEqual(["47"])
    cleanup()
    // Only once: the next time they open it, it begins at the top.
    scrolledTo = []
    vi.stubGlobal("scrollY", 0)
    await open("kjv")
    expect(scrolledTo).toEqual([])
  })

  it("has the page stop short of the bar at the top, also when a long name or big letters give that a second row", async () => {
    const stopsAt = () => document.documentElement.style.getPropertyValue("--top-bar")
    await open("bsb")
    expect(stopsAt()).toBe("56px")
    bar = 116
    window.dispatchEvent(new Event("resize"))
    expect(stopsAt()).toBe("116px")
    // Verse 47 is under it now, but for the end of its last line.
    top = 170 - 47 * 100
    vi.stubGlobal("scrollY", 4600)
    goOnFromHere("/bible/john/6/kjv")
    cleanup()
    expect(stopsAt()).toBe("")
    await open("kjv")
    expect(scrolledTo).toEqual(["48"])
  })

  it("begins at the top when they were there, and in any other chapter", async () => {
    await open("bsb")
    vi.stubGlobal("scrollY", 0)
    goOnFromHere("/bible/john/6/kjv")
    cleanup()
    await open("kjv")
    expect(scrolledTo).toEqual([])
    vi.stubGlobal("scrollY", 4600)
    goOnFromHere("/bible/john/7/kjv")
    cleanup()
    await open("kjv")
    expect(scrolledTo).toEqual([])
  })

  it("only closes the menu when it's the one they're in already", async () => {
    await open("kjv")
    await userEvent.click((await menu()).getByRole("link", { name: /^KJV/ }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(went).toEqual([])
    // It may be somebody else's link. Now it's theirs, too.
    expect(window.localStorage.getItem("ctj-bible-in")).toBe("kjv")
  })
})
