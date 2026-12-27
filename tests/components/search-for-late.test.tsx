// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
vi.mock("@/components/public/offline/worker", () => ({ opensWithoutSignal: async () => false }))
// On weak signal, everything that people say when something hurts is still on its way.
vi.mock("@/lib/bible/hurts", () => new Promise(() => {}))

import { Find } from "@/components/public/bible/find"
import { router } from "../helpers/navigation"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it("doesn't wait for long to hear if it hurts, and keeps the words out of the address until it knows", async () => {
  vi.useFakeTimers()
  window.history.replaceState(null, "", "/bible")
  render(<Find q="" longest={200} />)
  const look = (words: string) => {
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: words } })
    fireEvent.submit(screen.getByRole("search"))
  }
  look("love")
  await act(() => vi.advanceTimersByTimeAsync(1_000))
  expect(router.push).not.toHaveBeenCalled()
  // It says that it's looking.
  expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("aria-busy", "true")
  await act(() => vi.advanceTimersByTimeAsync(600))
  expect(router.push).toHaveBeenCalledTimes(1)
  expect(router.push.mock.calls[0][0]).toMatch(/^\/bible\?q=&own=[a-z0-9]+$/)
  // A place in the Bible needs none of it.
  look("Romans 8:28")
  await act(() => vi.advanceTimersByTimeAsync(0))
  expect(router.push).toHaveBeenLastCalledWith("/bible?q=Romans+8%3A28")
})
