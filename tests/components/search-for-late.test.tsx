// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)
vi.mock("@/components/public/offline/worker", () => ({ opensWithoutSignal: async () => false }))
// On weak signal, everything that people say when something hurts is still on its way.
const phrases = vi.hoisted(() => ({ arrive: [] as ((them: { isPersonal: (q: string) => boolean }) => void)[] }))
vi.mock("@/components/public/bible/load-phrases", () => ({ loadPhrases: () => new Promise((resolve) => phrases.arrive.push(resolve)) }))

import { Find } from "@/components/public/bible/find"
import { router } from "../helpers/navigation"

afterEach(() => {
  cleanup()
  router.push.mockReset()
  vi.useRealTimers()
})
const look = (words: string) => {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: words } })
  fireEvent.submit(screen.getByRole("search"))
}

it("doesn't wait for long to hear if it hurts, and keeps the words out of the address until it knows", async () => {
  vi.useFakeTimers()
  window.history.replaceState(null, "", "/bible")
  render(<Find q="" longest={200} />)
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

it("takes nobody away from where they've gone since, or from what they looked for after that", async () => {
  vi.useFakeTimers()
  window.history.replaceState(null, "", "/bible")
  render(<Find q="" longest={200} />)
  look("love")
  await act(() => vi.advanceTimersByTimeAsync(300))
  look("John 3:16")
  await act(() => vi.advanceTimersByTimeAsync(3_000))
  expect(router.push.mock.calls).toEqual([["/bible?q=John+3%3A16"]])
  expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("aria-busy", "false")
  // They tapped on Pray meanwhile, and that one is on its way.
  const pray = document.body.appendChild(Object.assign(document.createElement("a"), { href: "#", textContent: "Pray" }))
  look("grace")
  await act(() => vi.advanceTimersByTimeAsync(300))
  act(() => pray.click())
  expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("aria-busy", "false")
  await act(() => vi.advanceTimersByTimeAsync(3_000))
  expect(router.push).toHaveBeenCalledTimes(1)
  pray.remove()
  // Or that page is there already.
  look("hope")
  await act(() => vi.advanceTimersByTimeAsync(300))
  cleanup()
  await act(() => vi.advanceTimersByTimeAsync(3_000))
  expect(router.push).toHaveBeenCalledTimes(1)
})

it("puts ordinary words back in the address once it knows, so that the page can be loaded again", async () => {
  vi.useFakeTimers()
  for (const words of ["grace", "ayoko na"]) {
    window.history.replaceState(null, "", "/bible")
    phrases.arrive = []
    render(<Find q="" longest={200} />)
    look(words)
    await act(() => vi.advanceTimersByTimeAsync(1_600))
    const address = router.push.mock.calls.at(-1)![0] as string
    expect(address).toMatch(/^\/bible\?q=&own=/)
    phrases.arrive.forEach((arrive) => arrive({ isPersonal: (q) => q === "ayoko na" }))
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    // The page took longer than the phrases did.
    window.history.replaceState(null, "", address)
    await act(() => vi.advanceTimersByTimeAsync(1_000))
    expect(window.location.pathname + window.location.search).toBe(words === "grace" ? "/bible?q=grace" : address)
    cleanup()
  }
})
