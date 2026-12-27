import { describe, expect, it } from "vitest"
import { brogueSvg } from "@/components/brand/brogue"
import { treadSvg } from "@/components/brand/tread"

const SEEDS = Array.from({ length: 200 }, (_, i) => `event-${i}`)
const HERO = { width: 360, height: 140 }

describe("the print of the young adults' look", () => {
  it("is always the same for the same event, and there are many", () => {
    expect(brogueSvg("one", HERO)).toBe(brogueSvg("one", HERO))
    expect(new Set(SEEDS.map((seed) => brogueSvg(seed, HERO))).size).toBeGreaterThan(60)
  })

  it("is a drawing without a mistake in it, at every size it's used in", () => {
    for (const size of [HERO, { width: 96, height: 112, tile: 16 }, { width: 60, height: 60, tile: 14 }, { width: 360, height: 40, tile: 16, pivotAt: [0.5, 0.5] as const, pivot: 1.6 }, { width: 440, height: 440, tile: 26 }]) {
      for (const seed of SEEDS) expect(brogueSvg(seed, size), `${seed} ${size.width}x${size.height}`).not.toMatch(/NaN|Infinity|undefined|r="-/)
    }
  })

  it("is small, because a page can have thirty", () => {
    const most = Math.max(...SEEDS.map((seed) => brogueSvg(seed, HERO).length))
    expect(most).toBeLessThan(4000)
    expect(Math.max(...SEEDS.map((seed) => treadSvg(seed, HERO).length))).toBeLessThan(1700)
  })
})
