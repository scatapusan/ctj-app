// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const api = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api-client", async (original) => ({ ...(await original<object>()), api }))

import { NotThereYet } from "@/components/public/check-in/not-there-yet"

/** One pass can be open twice: in the app and in the browser, or in two tabs. */
const EVENT = { id: "e1", mode: "checkin" } as const
const reload = vi.fn()
const replace = vi.fn()
let inView: DocumentVisibilityState

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  inView = "visible"
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => inView)
  vi.stubGlobal("location", { ...window.location, reload, replace })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("a check-in that's taken back", () => {
  it("is told to the other tabs, before this one moves on", async () => {
    api.mockResolvedValue({ ok: true })
    render(<NotThereYet event={EVENT} memberId="kyla" />)
    await userEvent.click(screen.getByRole("button", { name: "I'm not there yet" }))
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/attend?event=e1"))
    expect(Number(window.localStorage.getItem("ctj-taken-back"))).toBeGreaterThan(0)
    expect(reload).not.toHaveBeenCalled()
  })

  it("makes a pass in another tab load itself again, as soon as somebody looks at it", () => {
    render(<NotThereYet event={EVENT} memberId="kyla" />)
    const later = String(Date.now() + 1000)
    inView = "hidden"
    window.localStorage.setItem("ctj-taken-back", later)
    act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "ctj-taken-back", newValue: later })))
    expect(reload).not.toHaveBeenCalled()
    inView = "visible"
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it("is heard of on a phone whose clock was put right in between", () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2027-06-01T09:00:00+08:00") })
    render(<NotThereYet event={EVENT} memberId="kyla" />)
    vi.setSystemTime(new Date("2026-12-27T09:00:00+08:00"))
    window.localStorage.setItem("ctj-taken-back", String(Date.now()))
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    expect(reload).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it("is nothing to a pass that was made after it", () => {
    window.localStorage.setItem("ctj-taken-back", String(Date.now() - 1000))
    render(<NotThereYet event={EVENT} memberId="kyla" />)
    act(() => void document.dispatchEvent(new Event("visibilitychange")))
    act(() => void window.dispatchEvent(new Event("pageshow")))
    expect(reload).not.toHaveBeenCalled()
  })
})
