import { describe, expect, it } from "vitest"
import defaultTheme from "tailwindcss/defaultTheme"
import config from "@/tailwind.config"
import { buttonVariants } from "@/components/ui/button"

/**
 * Some people set their phone to very big letters. The letters have to grow, and
 * a phone is still only so wide.
 */
describe("very big letters", () => {
  const spacing = config.theme!.spacing as Record<string, string>

  it("don't make the room around them bigger too, and nothing changes for anybody else", () => {
    expect(Object.keys(spacing)).toEqual(Object.keys(defaultTheme.spacing))
    for (const [step, size] of Object.entries(defaultTheme.spacing)) {
      expect(spacing[step], step).toMatch(/^[\d.]+px$/)
      // A rem is 16px, unless somebody likes their letters bigger.
      expect(parseFloat(spacing[step]), step).toBe(size.endsWith("rem") ? parseFloat(size) * 16 : parseFloat(size))
    }
  })

  it("go on to a second line in a button, instead of out of it", () => {
    const button = buttonVariants().split(" ")
    expect(button).toContain("max-w-full")
    expect(button).not.toContain("whitespace-nowrap")
  })
})
