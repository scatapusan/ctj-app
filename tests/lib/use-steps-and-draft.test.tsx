// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { useDraft } from "@/lib/use-draft"
import { useSteps } from "@/lib/use-steps"

afterEach(cleanup)

describe("useDraft", () => {
  beforeEach(() => window.sessionStorage.clear())

  it("brings back what was typed after the tab was thrown away", () => {
    const first = renderHook(() => useDraft("new:e1", { name: "", mobile: "" }))
    act(() => first.result.current.change({ name: "Bea" }))
    first.unmount()
    const again = renderHook(() => useDraft("new:e1", { name: "", mobile: "" }))
    expect(again.result.current.value).toEqual({ name: "Bea", mobile: "" })
  })

  it("never shows one person's answers to the next", () => {
    const { result, rerender } = renderHook(({ key }) => useDraft(key, { name: "" }), { initialProps: { key: "a" } })
    act(() => result.current.change({ name: "Bea" }))
    rerender({ key: "b" })
    expect(result.current.value).toEqual({ name: "" })
  })

  it("is gone once cleared", () => {
    const { result } = renderHook(() => useDraft("a", { name: "" }))
    act(() => result.current.change({ name: "Bea" }))
    act(() => result.current.clear())
    expect(window.sessionStorage.length).toBe(0)
  })

  it("carries on when what was saved can't be read", () => {
    window.sessionStorage.setItem("a", "{not json")
    expect(renderHook(() => useDraft("a", { name: "" })).result.current.value).toEqual({ name: "" })
  })
})

describe("useSteps", () => {
  it("goes one step back when the phone's Back button is pressed", async () => {
    const { result } = renderHook(() => useSteps("find"))
    act(() => result.current.go("confirm"))
    act(() => result.current.go("form"))
    expect(result.current.step).toBe("form")
    act(() => window.history.back())
    await waitFor(() => expect(result.current.step).toBe("confirm"))
    act(() => result.current.back())
    await waitFor(() => expect(result.current.step).toBe("find"))
  })

  it("doesn't go back into a form that has been sent", async () => {
    const { result } = renderHook(() => useSteps("find"))
    act(() => result.current.go("form"))
    act(() => result.current.finish("done"))
    expect(result.current.step).toBe("done")
    // The history has been wound back to where the page began.
    await waitFor(() => expect((window.history.state as { step?: number } | null)?.step ?? 0).toBe(0))
    expect(result.current.step).toBe("done")
  })
})
