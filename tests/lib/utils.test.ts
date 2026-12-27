import { describe, expect, it } from "vitest"
import { cn } from "@/lib/utils"

describe("cn", () => {
  it("lets a later class win", () => {
    expect(cn("px-2 text-sm", "px-4 text-lg")).toBe("px-4 text-lg")
    expect(cn("leading-none", "leading-tight")).toBe("leading-tight")
  })

  it("keeps a line height when a size comes after it", () => {
    expect(cn("leading-none", "text-[13px]")).toBe("leading-none text-[13px]")
  })

  it("keeps the line around what has focus, and how thick it is", () => {
    const ring = "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
    expect(cn(ring)).toBe(ring)
    expect(cn("outline outline-2", "outline-[3px]")).toBe("outline outline-[3px]")
    expect(cn("outline", "outline-none")).toBe("outline-none")
    expect(cn("outline-none", "outline-dashed outline-offset-4")).toBe("outline-dashed outline-offset-4")
  })
})
