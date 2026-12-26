// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { useSteps } from "@/lib/use-steps"

afterEach(cleanup)

/** Which step the browser thinks this is. */
const inBrowser = () => (window.history.state as { step?: number } | null)?.step ?? 0

describe("after the phone has reloaded the page", () => {
  it("goes back at the first press", async () => {
    const before = renderHook(() => useSteps("find"))
    act(() => before.result.current.go("form"))
    before.unmount()

    // The same place in the browser's history, and a page that starts over.
    const { result } = renderHook(() => useSteps("find"))
    act(() => result.current.go("form"))
    expect(result.current.step).toBe("form")
    act(() => result.current.back())
    await waitFor(() => expect(result.current.step).toBe("find"))
  })
})

describe("finishing on a step with another one behind it", () => {
  it.each([
    ["from the first step", []],
    ["from the second", ["pin"]],
    ["from the third", ["pin", "help"]],
  ])("%s, goes back to that one and no further", async (_from, before) => {
    const { result } = renderHook(() => useSteps("who"))
    for (const step of before) act(() => result.current.go(step))
    const go = vi.spyOn(window.history, "go")
    act(() => result.current.finish("page", "sheet"))
    expect(result.current.step).toBe("sheet")
    // Never a step added while the browser is still on its way back.
    expect(go).toHaveBeenCalledTimes(before.length > 1 ? 1 : 0)
    go.mockRestore()
    await waitFor(() => expect(inBrowser()).toBe(1))

    act(() => result.current.back())
    await waitFor(() => expect(result.current.step).toBe("page"))
    expect(inBrowser()).toBe(0)
  })
})
