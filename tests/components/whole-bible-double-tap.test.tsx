// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"

const { keepWholeBible, removeWholeBible, state } = vi.hoisted(() => ({
  keepWholeBible: vi.fn(),
  removeWholeBible: vi.fn(),
  state: { now: { books: 0, coming: false, stopped: null as string | null } },
}))
vi.mock("@/components/public/offline/whole-bible", () => ({ keepWholeBible, removeWholeBible, useWholeBible: () => state.now }))
vi.mock("@/components/public/offline/worker", () => ({ canKeep: async () => "yes" }))

import { WholeBibleCard } from "@/components/public/offline/whole-bible-card"

afterEach(cleanup)

it("isn't cancelled by the second tap of a quick two on Keep it", async () => {
  const { rerender } = render(<WholeBibleCard />)
  const at = { detail: 1, clientX: 300, clientY: 380 }
  fireEvent.click(screen.getByRole("button", { name: "Keep it" }), at)
  expect(keepWholeBible).toHaveBeenCalledOnce()
  state.now = { books: 0, coming: true, stopped: null }
  rerender(<WholeBibleCard />)
  await new Promise((resolve) => setTimeout(resolve, 100))
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }), at)
  expect(removeWholeBible).not.toHaveBeenCalled()
})
