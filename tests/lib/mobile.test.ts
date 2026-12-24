import { describe, it, expect } from "vitest"
import { dialable, formatMobile, mobileKey, sameMobile } from "@/lib/mobile"

describe("mobile numbers", () => {
  it("match however they were typed", () => {
    for (const typed of ["09171234567", "0917 123 4567", "+63 917-123-4567", "639171234567", "9171234567", "0917.123.4567 (nanay)"]) {
      expect(mobileKey(typed), typed).toBe("9171234567")
    }
    expect(sameMobile("0917 123 4567", "+639171234567")).toBe(true)
  })

  it("do not match things that aren't mobile numbers", () => {
    expect(mobileKey("8942 1234")).toBeNull()
    expect(mobileKey("n/a")).toBeNull()
    expect(sameMobile("n/a", "n/a")).toBe(false)
    expect(sameMobile(null, null)).toBe(false)
  })

  it("read easily, and dial from anywhere", () => {
    expect(formatMobile("+639171234567")).toBe("0917 123 4567")
    expect(formatMobile(" 8942 1234 ")).toBe("8942 1234")
    expect(dialable("0917 123 4567")).toBe("+639171234567")
    expect(dialable("8942 1234")).toBe("89421234")
    expect(dialable("none")).toBeNull()
  })
})
