import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { findLookalikes, type TypedPerson } from "@/lib/new-person"

/** Brothers and sisters give their mother's number, and Filipino parents like names that go together. */
const NUMBER = "0917 555 0470"

const onFile = (first_name: string, birthdate: string | null) => ({
  id: first_name,
  first_name,
  last_name: "Evangelista",
  nickname: null,
  birthdate,
  contact_number: NUMBER,
  emergency_contact_number: null,
  is_guest: false,
  created_at: "2026-09-27T06:00:00Z",
  privacy_consent_at: "2026-09-27T06:00:00Z",
})

async function same(typed: Partial<TypedPerson>, person: ReturnType<typeof onFile>) {
  const database = {
    from: () => ({ select: () => ({ order: () => ({ range: () => ({ returns: async () => ({ data: [person], error: null }) }) }) }) }),
  } as unknown as SupabaseClient
  const [found] = await findLookalikes(database, { firstName: "", lastName: "Evangelista", contactNumber: NUMBER, ...typed })
  return found.same
}

describe("brothers and sisters on one number", () => {
  it("are two people when their names are a letter apart", async () => {
    expect(await same({ firstName: "Kyle", birthdate: "2010-01-05" }, onFile("Kyla", "2011-08-20"))).toBe(false)
  })

  it("are two people when only the first of two names is the same", async () => {
    for (const [one, other] of [["John Paul", "John Mark"], ["Ma. Teresa", "Ma. Cristina"]]) {
      expect(await same({ firstName: one, birthdate: "2010-01-05" }, onFile(other, "2011-08-20")), one).toBe(false)
      expect(await same({ firstName: one, birthdate: "2010-01-05" }, onFile(other, null)), one).toBe(false)
    }
  })
})

describe("brothers who both write only John", () => {
  it("are told apart by their birthdays", async () => {
    expect(await same({ firstName: "John", birthdate: "2012-08-09" }, onFile("John", "2010-03-04"))).toBe(false)
    // The day, the month or the year mistyped, and he's still himself.
    for (const birthdate of ["2010-03-14", "2010-04-04", "2011-03-04"]) {
      expect(await same({ firstName: "John", birthdate }, onFile("John", "2010-03-04")), birthdate).toBe(true)
    }
  })
})

describe("one person on one number", () => {
  it("is still found by the first of two names, or with a typo in the birthday", async () => {
    expect(await same({ firstName: "Hannah", birthdate: "2010-01-05" }, onFile("Hannah Grace", "2010-01-06"))).toBe(true)
    expect(await same({ firstName: "Hannah Grace", birthdate: "2010-01-05" }, onFile("Hannah", "2010-01-06"))).toBe(true)
    expect(await same({ firstName: "Hannah", birthdate: "2010-01-05" }, onFile("Hannah", "2009-01-05"))).toBe(true)
  })

  it("is a second record when the name is misspelled, because twins look just like that", async () => {
    expect(await same({ firstName: "Mara", birthdate: "2010-01-05" }, onFile("Maya", "2010-01-05"))).toBe(false)
    expect(await same({ firstName: "Joshua", birthdate: "2010-01-05" }, onFile("Jhoshua", "2010-01-05"))).toBe(false)
  })
})
