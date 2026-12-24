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
})
