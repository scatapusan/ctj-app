// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest"
import { heldAt } from "@/components/admin/disciples/map/use-drag"

const width = window.innerWidth
afterEach(() => void Object.assign(window, { innerWidth: width }))

/** Where the middle of the card in their hand is, from the left. */
const middle = (x: number) => Number(/translate\((-?[\d.]+)px/.exec(heldAt({ x, y: 500 }, true))![1])

it("keeps the card in their hand on the screen, with the whole name of who would get them", () => {
  for (const innerWidth of [320, 360, 390]) {
    Object.assign(window, { innerWidth })
    for (const x of [0, 20, 60, innerWidth / 2, innerWidth - 30, innerWidth]) {
      expect(middle(x) - 75, `${x} of ${innerWidth}`).toBeGreaterThanOrEqual(8)
      expect(middle(x) + 75, `${x} of ${innerWidth}`).toBeLessThanOrEqual(innerWidth - 8)
    }
    // Everywhere else it stays with the finger.
    expect(middle(innerWidth / 2)).toBe(innerWidth / 2)
  }
})
