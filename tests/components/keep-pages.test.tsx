// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"

const kept = vi.hoisted(() => [] as string[])
vi.mock("@/components/public/offline/worker", () => ({ keepOnPhone: async (path: string) => void kept.push(path) }))
const at = vi.hoisted(() => ({ path: "/" }))
vi.mock("next/navigation", () => ({ usePathname: () => at.path }))

import { KeepPages } from "@/components/public/offline/keep-pages"

beforeEach(() => {
  vi.useFakeTimers()
  kept.length = 0
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("says which page was opened, one after the other", () => {
  at.path = "/study"
  const { rerender } = render(<KeepPages />)
  act(() => vi.advanceTimersByTime(10))
  at.path = "/study/the-vine"
  rerender(<KeepPages />)
  act(() => vi.advanceTimersByTime(10))
  expect(kept).toEqual(["/study", "/study/the-vine"])
})

it("leaves the signal to whoever is checking in, from the front page on", () => {
  at.path = "/"
  const { rerender } = render(<KeepPages />)
  act(() => vi.advanceTimersByTime(5000))
  for (const path of ["/attend", "/retreat"]) {
    at.path = path
    rerender(<KeepPages />)
    act(() => vi.advanceTimersByTime(60_000))
  }
  expect(kept).toEqual([])
  // Somebody who stays on the front page isn't checking in.
  at.path = "/"
  rerender(<KeepPages />)
  act(() => vi.advanceTimersByTime(10_000))
  expect(kept).toEqual(["/"])
})
