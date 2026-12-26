// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { setPrayed } from "@/components/public/pray/on-this-phone"
import { keep, kept } from "@/lib/bible/on-this-phone"

/** A phone with no room left. It can still read what it kept before, and keep nothing new. */
const full = () =>
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError")
  })

beforeEach(() => window.localStorage.clear())
afterEach(() => vi.restoreAllMocks())

it("goes by the last tap, and not by what it still had room for", () => {
  keep("ctj-plans", "day 1")
  const phone = full()
  keep("ctj-plans", "day 2")
  expect(kept("ctj-plans")).toBe("day 2")
  // Room again, and it's kept for good.
  phone.mockRestore()
  keep("ctj-plans", "day 3")
  expect([kept("ctj-plans"), window.localStorage.getItem("ctj-plans")]).toEqual(["day 3", "day 3"])
})

it("tells the server once that somebody prayed, and not forever", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ ok: true })))
  vi.stubGlobal("fetch", fetch)
  const prayer = (id: string) => ({ id, kind: "ask" as const, updates: [] })
  // One was still to be told when the phone filled up.
  window.localStorage.setItem("ctj-prayed-to-tell", JSON.stringify([{ id: "a", takeBack: false }]))
  full()
  setPrayed(prayer("b"), true)
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(fetch).toHaveBeenCalledTimes(2)
  expect(kept("ctj-prayed-to-tell")).toBe("[]")
  vi.unstubAllGlobals()
})
