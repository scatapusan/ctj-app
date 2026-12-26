import { describe, expect, it } from "vitest"
import { isImported, isTheirBirthday, isUntouched } from "@/lib/imported"

const imported = { birthdate: "2008-05-03", created_at: "2026-04-01T06:00:00Z", privacy_consent_at: null }
const signedUp = { birthdate: "2008-05-03", created_at: "2026-09-27T06:00:00Z", privacy_consent_at: "2026-09-27T06:00:00Z" }

describe("people from the old app", () => {
  it("are the ones who hadn't agreed to anything when their record was made", () => {
    expect(isImported(imported)).toBe(true)
    expect(isImported(signedUp)).toBe(false)
    // Agreed later, on the retreat form. Still imported.
    expect(isImported({ ...imported, privacy_consent_at: "2026-08-12T10:00:00Z" })).toBe(true)
  })

  it("aren't the ones a leader typed in at the door, who haven't agreed to anything either", () => {
    expect(isImported({ created_at: "2026-12-25T06:00:00Z", privacy_consent_at: null })).toBe(false)
  })

  it("may type the day after the one we have", () => {
    expect(isTheirBirthday("2008-05-03", imported)).toBe(true)
    expect(isTheirBirthday("2008-05-04", imported)).toBe(true)
    expect(isTheirBirthday("2008-01-01", { ...imported, birthdate: "2007-12-31" })).toBe(true)
    for (const wrong of ["2008-05-02", "2008-05-05", "", undefined]) expect(isTheirBirthday(wrong, imported)).toBe(false)
  })

  it("nobody else may", () => {
    expect(isTheirBirthday("2008-05-03", signedUp)).toBe(true)
    expect(isTheirBirthday("2008-05-04", signedUp)).toBe(false)
  })

  it("are untouched until their details change", () => {
    expect(isUntouched({ created_at: "a", updated_at: "a" })).toBe(true)
    expect(isUntouched({ created_at: "a", updated_at: "b" })).toBe(false)
  })
})
