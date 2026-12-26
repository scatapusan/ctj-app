// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { Toaster } from "@/components/ui/toaster"
import { toast } from "@/lib/toast"

afterEach(cleanup)

/** A thumb, `ms` after the page opened. */
function tap(button: HTMLElement, ms: number) {
  const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: 300, clientY: 600 })
  Object.defineProperty(click, "timeStamp", { value: ms })
  fireEvent(button, click)
}

describe("two messages with an Undo", () => {
  it("aren't both undone by a double tap on the first", async () => {
    const undone: string[] = []
    render(<Toaster />)
    act(() => {
      for (const name of ["Mika", "Angel"]) toast.success(`${name} is on the list`, { action: { label: "Undo", onClick: () => undone.push(name) } })
    })
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Undo" })).toHaveLength(2))
    const [first, second] = screen.getAllByRole("button", { name: "Undo" })
    tap(first, 1000)
    // Hers has gone by now, and the other one is where it was.
    tap(second, 1450)
    expect(undone).toHaveLength(1)
    tap(second, 3000)
    expect(undone.sort()).toEqual(["Angel", "Mika"])
  })
})

vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
