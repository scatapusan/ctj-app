// @vitest-environment jsdom
import { readFileSync } from "node:fs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { putOnTheLook } from "@/lib/look"

const page = document.documentElement
const forget = () => (document.cookie = "ctj_look=;path=/;max-age=0")
/** As a page that begins to load does. */
const open = (address = "/") => {
  window.history.replaceState(null, "", address)
  document.head.innerHTML = ""
  delete page.dataset.look
  delete page.dataset.mode
  new Function(putOnTheLook)()
  return { ...page.dataset }
}
let phoneIsDark: boolean

beforeEach(() => {
  forget()
  phoneIsDark = false
  vi.resetModules()
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("dark") && phoneIsDark, addEventListener() {}, removeEventListener() {} }))
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })))
})
afterEach(() => vi.unstubAllGlobals())

describe("before anything is drawn", () => {
  it("is as it always was, for whoever hasn't chosen", () => {
    phoneIsDark = true
    expect(open()).toEqual({})
  })

  it("is what this phone has chosen", () => {
    document.cookie = "ctj_people=somebody.signed;path=/"
    document.cookie = "ctj_look=young-adult.dark;path=/"
    expect(open()).toEqual({ look: "young-adult", mode: "dark" })
    document.cookie = "ctj_look=youth.phone;path=/"
    expect(open()).toEqual({})
    phoneIsDark = true
    expect(open()).toEqual({ mode: "dark" })
  })

  it("isn't anything that somebody else made up", () => {
    for (const odd of ["neon.dark", "young-adult", "young-adult.dark\u0022", ".", "youth.dim"]) {
      forget()
      document.cookie = `ctj_look=${encodeURIComponent(odd)};path=/`
      expect(open(), odd).toEqual({})
    }
  })

  it("is what the link in the group chat asks for, and stays that way", () => {
    document.cookie = "ctj_look=youth.dark;path=/"
    expect(open("/study?look=young-adult")).toEqual({ look: "young-adult", mode: "dark" })
    expect(open("/study")).toEqual({ look: "young-adult", mode: "dark" })
    expect(open("/study?look=something")).toEqual({ look: "young-adult", mode: "dark" })
  })
})

/** What the browser is told for the bar above the page. */
const bars = () => [...document.querySelectorAll<HTMLMetaElement>("meta[name=theme-color]")].map(({ content }) => content)

describe("the bar above the page", () => {
  it("has the page's own color from the start, and changes with it", async () => {
    open()
    expect(bars()).toEqual(["#FFFDF6"])
    document.cookie = "ctj_look=young-adult.dark;path=/"
    open()
    expect(bars()).toEqual(["#10141E"])
    const { choose } = await import("@/lib/look")
    choose({ mode: "light" })
    expect(bars()).toEqual(["#F8FAFC"])
  })

  it("isn't Next's to bring, because that would come again with every page", () => {
    expect(readFileSync("app/layout.tsx", "utf8")).not.toContain("themeColor:")
  })
})

describe("a page that was open already", () => {
  it("has what was chosen in another tab, once somebody looks at it", async () => {
    open()
    const { currentChoice, keepLooking, onChoice } = await import("@/lib/look")
    expect(currentChoice()).toEqual({ look: "youth", mode: "light" })
    const told = vi.fn()
    const [stop, stopTelling] = [keepLooking(), onChoice(told)]
    document.cookie = "ctj_look=young-adult.dark;path=/"
    window.dispatchEvent(new Event("pageshow"))
    expect({ ...page.dataset }).toEqual({ look: "young-adult", mode: "dark" })
    expect(currentChoice()).toEqual({ look: "young-adult", mode: "dark" })
    window.dispatchEvent(new Event("focus"))
    expect(told).toHaveBeenCalledOnce()
    // Where nothing can be kept, what they've just chosen here stays.
    forget()
    window.dispatchEvent(new Event("focus"))
    expect({ ...page.dataset }).toEqual({ look: "young-adult", mode: "dark" })
    stop()
    stopTelling()
  })
})

describe("choosing", () => {
  it("changes the page at once, and is told to the server, because Safari forgets a page's own cookie within a week", async () => {
    open()
    const { choose, currentChoice } = await import("@/lib/look")
    choose({ look: "young-adult" })
    choose({ mode: "dark" })
    expect({ ...page.dataset }).toEqual({ look: "young-adult", mode: "dark" })
    expect(currentChoice()).toEqual({ look: "young-adult", mode: "dark" })
    expect(document.cookie).toContain("ctj_look=young-adult.dark")
    expect(fetch).toHaveBeenLastCalledWith("/api/look", expect.objectContaining({ method: "POST", body: JSON.stringify({ look: "young-adult", mode: "dark" }) }))
    choose({ look: "youth", mode: "light" })
    expect({ ...page.dataset }).toEqual({})
  })

  it("works without signal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))))
    const { choose } = await import("@/lib/look")
    choose({ look: "young-adult" })
    expect(page.dataset.look).toBe("young-adult")
  })
})
