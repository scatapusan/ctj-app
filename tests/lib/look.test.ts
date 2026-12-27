// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { putOnTheLook } from "@/lib/look"

const page = document.documentElement
const forget = () => (document.cookie = "ctj_look=;path=/;max-age=0")
/** As a page that begins to load does. */
const open = (address = "/") => {
  window.history.replaceState(null, "", address)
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
