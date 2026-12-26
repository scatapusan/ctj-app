import { describe, it, expect } from "vitest"
import { dialable, formatMobile, mobileKey, mobileKeys, numberKeys, numberProblem, sameMobile, shareNumber } from "@/lib/mobile"

describe("mobile numbers", () => {
  it("match however they were typed", () => {
    for (const typed of [
      "09171234567",
      "0917 123 4567",
      "0917 1234 567",
      "+63 917-123-4567",
      "+63 0917 123 4567",
      "0063 917 123 4567",
      "639171234567",
      "9171234567",
      "(0917) 1234567",
      "0917.123.4567 (nanay)",
      "Nanay: 0917 123 4567",
      "0917 123 4567 / 0928 555 6666",
      "0917 123 4567 0928 555 6666",
      "8123 4567 / 0917 123 4567",
    ]) {
      expect(mobileKey(typed), typed).toBe("9171234567")
    }
    expect(sameMobile("0917 123 4567", "+639171234567")).toBe(true)
  })

  it("are all found when there are two", () => {
    for (const typed of ["0917 333 4444 / 0928 555 6666", "0917 333 4444 0928 555 6666", "09173334444,09285556666", "Mama 0917-333-4444 Papa +63 928 555 6666"]) {
      expect(mobileKeys(typed), typed).toEqual(["9173334444", "9285556666"])
    }
    expect(mobileKeys("none")).toEqual([])
  })

  it("do not match things that aren't mobile numbers", () => {
    expect(mobileKey("8942 1234")).toBeNull()
    expect(mobileKey("n/a")).toBeNull()
    expect(sameMobile("n/a", "n/a")).toBe(false)
    expect(sameMobile(null, null)).toBe(false)
  })

  it("are never made out of a typo", () => {
    // The 1 typed twice. Cutting off the last digit would ring a stranger.
    expect(mobileKey("0917 11 234 567")).toBeNull()
    expect(formatMobile("0917 11 234 567")).toBe("0917 11 234 567")
    expect(dialable("0917 11 234 567")).toBe("091711234567")
    expect(mobileKey("0918 444 555")).toBeNull()
  })

  it("can be told apart from other numbers, which count too", () => {
    const same = (a: string, b: string) => shareNumber(numberKeys(a), numberKeys(b))
    expect(same("0917 123 4567", "+63 917-123-4567")).toBe(true)
    expect(same("+1 (415) 555-2671", "1 415 555 2671")).toBe(true)
    expect(same("8942 1234", "(02) 8942-1234")).toBe(true)
    expect(same("8942 1234", "8942 1235")).toBe(false)
    // The end of somebody's cellphone number isn't a house phone.
    expect(same("0917 8942 123", "8942 123")).toBe(false)
    expect(numberKeys("n/a, 12345")).toEqual([])
  })

  it("read easily, and dial from anywhere", () => {
    expect(formatMobile("+639171234567")).toBe("0917 123 4567")
    expect(formatMobile(" 8942 1234 ")).toBe("8942 1234")
    expect(dialable("0917 123 4567")).toBe("+639171234567")
    expect(dialable("8942 1234")).toBe("89421234")
    expect(dialable("+1 (415) 555-2671")).toBe("+14155552671")
    expect(dialable("none")).toBeNull()
  })

  it("keep what else was written", () => {
    expect(formatMobile("0917 333 4444 / 0928 555 6666")).toBe("0917 333 4444 / 0928 555 6666")
    expect(formatMobile("09171112222 (nanay)")).toBe("09171112222 (nanay)")
    expect(dialable("0917 333 4444 / 0928 555 6666")).toBe("+639173334444")
  })
})

describe("a number someone has just typed", () => {
  it("is fine when it can be called", () => {
    for (const typed of ["", "  ", "0917 123 4567", "+63 917 123 4567", "09171234567 (nanay)", "+1 415 555 2671", "+971 50 123 4567"]) {
      expect(numberProblem(typed, { cellphoneOnly: true }), typed).toBeNull()
    }
  })

  it("may be a house phone for a parent, but not for finding someone by", () => {
    for (const typed of ["8942 1234", "(02) 8942-1234", "+63 2 8942 1234"]) {
      expect(numberProblem(typed), typed).toBeNull()
      expect(numberProblem(typed, { cellphoneOnly: true }), typed).not.toBeNull()
    }
  })

  it("is questioned when a digit is missing, or there's one too many", () => {
    expect(numberProblem("0918 444 555")).toBe("That has 10 digits. A cellphone number has 11, like 0917 123 4567.")
    expect(numberProblem("0917 11 234 567")).toBe("That has 12 digits. A cellphone number has 11, like 0917 123 4567.")
    for (const typed of ["0917 555", "+63 917 123 456", "917 123 456", "ask my mom", "12345"]) {
      expect(numberProblem(typed), typed).not.toBeNull()
    }
  })
})
