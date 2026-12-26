// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

vi.mock("next/navigation", async () => (await import("../helpers/navigation")).navigation)

import { Pray } from "@/components/public/pray/pray"
import { tap } from "../helpers/console-page"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.sessionStorage.clear()
})

it("a double tap on Send doesn't call anyone, or send what they haven't read", () => {
  const fetch = vi.fn(async () => new Response("{}"))
  vi.stubGlobal("fetch", fetch)
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} })
  window.scrollTo = vi.fn()
  window.history.replaceState(null, "", "/pray?write=ask")
  const verse = { words: "Amen", reference: "John 3:16" }
  render(<Pray first={{ enabled: true, today: "2026-12-26", prayers: [] }} verses={{ toBegin: verse, toEnd: verse }} />)
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "I want to die" } })
  tap(screen.getByRole("button", { name: "Send" }))

  const called = vi.fn((event: MouseEvent) => event.preventDefault())
  screen.getByRole("link", { name: "1553" }).addEventListener("click", called)
  tap(screen.getByRole("link", { name: "1553" }), { after: 200 })
  tap(screen.getByRole("button", { name: "Send it to the leaders too" }), { after: 200 })
  expect(called).not.toHaveBeenCalled()
  expect(fetch).not.toHaveBeenCalledWith("/api/prayers", expect.anything())

  // Once they've had time to look, it's theirs to choose.
  tap(screen.getByRole("link", { name: "1553" }))
  expect(called).toHaveBeenCalledOnce()
  tap(screen.getByRole("button", { name: "Send it to the leaders too" }))
  expect(fetch).toHaveBeenCalledWith("/api/prayers", expect.anything())
})
