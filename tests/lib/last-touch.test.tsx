// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { sinceLastTouch, useNotesTouches } from "@/lib/last-touch"

function Console() {
  useNotesTouches()
  return null
}
const MINUTE = 60_000

beforeEach(() => vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-27T15:00:00+08:00") }))
afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.useRealTimers()
})

it("knows how long nobody has touched the console", () => {
  render(<Console />)
  expect(sinceLastTouch()).toBeGreaterThan(30 * MINUTE)
  window.dispatchEvent(new Event("pointerdown"))
  vi.setSystemTime(Date.now() + 4 * MINUTE)
  expect(sinceLastTouch()).toBe(4 * MINUTE)
})

it("goes on noting touches on a laptop whose clock was an hour fast, and is put right", () => {
  render(<Console />)
  window.dispatchEvent(new Event("pointerdown"))
  vi.setSystemTime(Date.now() - 60 * MINUTE)
  // Nobody can say how long ago that was, so the big screen closes what's beside it.
  expect(sinceLastTouch()).toBe(Infinity)
  // But not again and again under the hands of whoever is at it.
  window.dispatchEvent(new Event("keydown"))
  expect(sinceLastTouch()).toBe(0)
})
