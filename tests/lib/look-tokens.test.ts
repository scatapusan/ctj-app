import { describe, expect, it } from "vitest"
import { asHsl, asVariables, BARKADA_DAY, BARKADA_NIGHT, INK_AT_NIGHT, YOUNG_ADULT_DAY, YOUNG_ADULT_NIGHT, YOUNG_ADULT_ON_INK, type Colors } from "@/lib/look-tokens"

/** By the WCAG 2.1 formula. Most of these screens are used in daylight, on cheap phones. */
const bright = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255
    return part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (one: string, other: string) => {
  const [light, dark] = [bright(one), bright(other)].sort((a, b) => b - a)
  return (light + 0.05) / (dark + 0.05)
}

/** The color itself, wherever its name leads. */
function colorOf(colors: Colors, name: string): string {
  const color = colors[name as keyof Colors]
  expect(color, name).toBeTruthy()
  return color.startsWith("#") ? color : colorOf(colors, color)
}

const SETS: Record<string, Colors> = {
  "Barkada, by day": BARKADA_DAY,
  "Barkada, at night": BARKADA_NIGHT,
  "Young adult, by day": YOUNG_ADULT_DAY,
  "Young adult, at night": YOUNG_ADULT_NIGHT,
  "Barkada, on ink at night": { ...BARKADA_DAY, ...INK_AT_NIGHT.barkada },
  "Young adult, on ink": { ...YOUNG_ADULT_DAY, ...YOUNG_ADULT_ON_INK },
  "Young adult, on ink at night": { ...YOUNG_ADULT_DAY, ...INK_AT_NIGHT["young adult"], ...YOUNG_ADULT_ON_INK },
}

/** What is read, and on what. */
const WORDS: [string, string[]][] = [
  ["foreground", ["background", "card", "secondary", "muted", "leaf", "river", "leather"]],
  ["muted-foreground", ["background", "card", "secondary", "muted"]],
  ["accent", ["background", "card", "secondary"]],
  ["destructive", ["background", "card"]],
  ["destructive-foreground", ["destructive"]],
  ["primary-foreground", ["primary", "primary-hover"]],
  ["action-foreground", ["action", "action-hover"]],
  ["background", ["foreground"]],
  ["on-chosen", ["foreground"]],
  ["leaf-deep", ["background", "card"]],
]
/** What shows where something is, or that it's on. */
const SHAPES: [string, string[]][] = [
  ["input", ["background", "card"]],
  ["border", ["background", "card"]],
  ["ring", ["background", "card"]],
  ["action", ["background", "card"]],
]

describe.each(Object.entries(SETS))("%s", (which, colors) => {
  const onInk = which.includes("on ink")

  it("can be read", () => {
    for (const [words, places] of WORDS) for (const place of places) expect(contrast(colorOf(colors, words), colorOf(colors, place)), `${words} on ${place}`).toBeGreaterThanOrEqual(4.5)
  })

  it.skipIf(onInk)("shows what can be filled in, and what has the cursor", () => {
    for (const [shape, places] of SHAPES) {
      // By day a yellow button has an outline and a shadow in ink.
      if (which === "Barkada, by day" && shape === "action") continue
      for (const place of places) expect(contrast(colorOf(colors, shape), colorOf(colors, place)), `${shape} on ${place}`).toBeGreaterThanOrEqual(3)
    }
  })

  it.runIf(onInk || which.includes("by day"))("has light words and a light main button on ink", () => {
    const ink = colorOf(colors, "foreground")
    for (const words of ["background", "on-ink", "primary"]) expect(contrast(colorOf(colors, words), ink), words).toBeGreaterThanOrEqual(4.5)
    if (onInk) expect(contrast(colorOf(colors, "action"), ink)).toBeGreaterThanOrEqual(3)
  })
})

it("turns into what the classes expect", () => {
  expect(asHsl("#FFC53D")).toBe("42.1 100% 62%")
  expect([asHsl("#FFFFFF"), asHsl("#000000"), asHsl("#808080")]).toEqual(["0 0% 100%", "0 0% 0%", "0 0% 50.2%"])
  expect(asVariables({ primary: "#FFC53D", action: "primary" })).toEqual({ "--primary": "42.1 100% 62%", "--action": "var(--primary)" })
})
