// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
vi.mock("@/components/public/offline/worker", () => ({ opensWithoutSignal: async () => false }))

import { Find } from "@/components/public/bible/find"
import { InTheNamedOne } from "@/components/public/bible/my-bible"
import { OutOfTheAddress, SearchLink } from "@/components/public/bible/search-for"
import { TYPED_COOKIE, wordsFor } from "@/lib/bible/typed"
import { router } from "../helpers/navigation"

/** What a page at that address is given: the words that go with its number, as Next reads them. */
const wordsAt = (address: string) => {
  const own = new URLSearchParams(address.split("?")[1]).get("own")
  const kept = document.cookie.split("; ").find((one) => one.startsWith(`${TYPED_COOKIE}=`))?.slice(TYPED_COOKIE.length + 1)
  return own && kept ? wordsFor(own, decodeURIComponent(kept)) : null
}
const WITHOUT_WORDS = /^\/bible\?q=&own=[a-z0-9]+(&|$)/

beforeEach(() => window.history.replaceState(null, "", "/bible"))
afterEach(() => {
  cleanup()
  document.cookie = `${TYPED_COOKIE}=; path=/bible; max-age=0`
  window.localStorage.clear()
  router.push.mockReset()
  router.replace.mockReset()
  vi.restoreAllMocks()
})

describe("what somebody looks for in the Bible", () => {
  const type = async (words: string) => {
    render(<Find q="" longest={200} />)
    await userEvent.type(screen.getByRole("searchbox"), `${words}{Enter}`)
    await waitFor(() => expect(router.push).toHaveBeenCalledTimes(1))
    return router.push.mock.calls[0][0] as string
  }

  it("is in the address, so that Back finds it and it can be sent to somebody", async () => {
    for (const [words, address] of [["love", "/bible?q=love"], ["the lord is my shepherd", "/bible?q=the+lord+is+my+shepherd"], ["john 3:16", "/bible?q=john+3%3A16"]]) {
      expect(await type(words)).toBe(address)
      expect(document.cookie).not.toContain(TYPED_COOKIE)
      cleanup()
      router.push.mockReset()
    }
  })

  it.each(["gusto ko na mamatay", "my stepdad touches me", "ayoko na 100%; = &", "help me please", "suicide", "pregnant"])("never is when it hurts: %s", async (words) => {
    window.localStorage.setItem("ctj-bible-in", "kjv")
    const address = await type(words)
    expect(address).toMatch(WITHOUT_WORDS)
    expect(address).toMatch(/&bible=kjv$/)
    // The page still knows what to look for.
    expect(wordsAt(address)).toBe(words)
  })

  it("never is for somebody who came from the front page either, where the browser doesn't show a cookie for /bible", async () => {
    vi.spyOn(Document.prototype, "cookie", "get").mockReturnValue("")
    expect(await type("gusto ko na mamatay")).toMatch(WITHOUT_WORDS)
  })

  it("is in the address after all in a browser that keeps no cookies, because the number to call is worth more", async () => {
    vi.spyOn(navigator, "cookieEnabled", "get").mockReturnValue(false)
    expect(await type("gusto ko na mamatay")).toBe("/bible?q=gusto+ko+na+mamatay")
  })

  it("stays out of it on the way to half of the Bible, too", async () => {
    render(
      <>
        <SearchLink q="pagod na pagod na ako" part="new" replace>New Testament</SearchLink>
        <SearchLink q="love" part="old">Old Testament</SearchLink>
      </>,
    )
    fireEvent.click(screen.getByRole("link", { name: "New Testament" }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1))
    const address = router.replace.mock.calls[0][0] as string
    expect(address).toMatch(WITHOUT_WORDS)
    expect(address).toMatch(/&in=new$/)
    expect(wordsAt(address)).toBe("pagod na pagod na ako")
    fireEvent.click(screen.getByRole("link", { name: "Old Testament" }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/bible?q=love&in=old"))
  })

  it("keeps the Bible that they named, in half of it too", async () => {
    render(
      <InTheNamedOne id="kjv">
        <SearchLink q="lord" part="old">Old Testament</SearchLink>
      </InTheNamedOne>,
    )
    fireEvent.click(screen.getByRole("link", { name: "Old Testament" }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith("/bible?q=lord+KJV&in=old&bible=kjv"))
  })

  it("goes out of an address that has it already", () => {
    window.history.replaceState(null, "", "/bible?q=gusto+ko+na+mamatay")
    document.title = "“gusto ko na mamatay” in the Bible · CTJCC Marikina"
    render(<OutOfTheAddress q="gusto ko na mamatay" />)
    expect(document.title).toBe("Bible · CTJCC Marikina")
    const address = window.location.pathname + window.location.search
    expect(address).toMatch(WITHOUT_WORDS)
    expect(wordsAt(address)).toBe("gusto ko na mamatay")
  })
})

describe("the words behind a number", () => {
  it("are only there for that one", () => {
    expect(wordsFor("k3f9", "k3f9.I. can't")).toBe("I. can't")
    for (const cookie of [undefined, "", "k3f9", "k3f8.ayoko na", ".ayoko na"]) expect(wordsFor("k3f9", cookie), String(cookie)).toBe("")
  })
})
