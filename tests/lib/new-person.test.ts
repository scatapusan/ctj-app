import type { SupabaseClient } from "@supabase/supabase-js"
import { describe, expect, it } from "vitest"
import { findLookalikes, isSamePerson, type TypedPerson } from "@/lib/new-person"

const person = (id: string, first_name: string, last_name: string, more: Record<string, unknown> = {}) => ({
  id,
  first_name,
  last_name,
  nickname: null,
  birthdate: null,
  contact_number: null,
  emergency_contact_number: null,
  is_guest: false,
  created_at: "2026-09-27T06:00:00Z",
  privacy_consent_at: "2026-09-27T06:00:00Z",
  ...more,
})

const ON_FILE = [
  person("joshua", "Joshua", "Magno", { nickname: "Josh", contact_number: "0917 555 0101", birthdate: "2005-02-10" }),
  person("alyssa", "Alyssa", "Concepcion", { nickname: "Aly" }),
  person("tricia", "Tricia", "Del Rosario"),
  person("jomar", "Jomar", "Reyes", { contact_number: "0919 555 0300", birthdate: "2006-03-04" }),
  person("nino", "Niño", "Santos", { contact_number: "0918 555 0400", birthdate: "2008-07-07" }),
  person("totoy", "Totoy", "Ramos", { emergency_contact_number: "0918 222 3333", birthdate: "2014-03-02" }),
  person("senior", "Ramon", "Cruz", { contact_number: "0917 555 0909", birthdate: "1975-01-01" }),
  person("paul", "John Paul", "Lim", { contact_number: "0920 555 0700", emergency_contact_number: "0920 555 0700", birthdate: "2010-10-10" }),
  person("mara", "Mara", "Lim", { contact_number: "0920 555 0700", emergency_contact_number: "0920 555 0700", birthdate: "2012-12-12" }),
  person("hannah", "Hannah Grace", "Sy", { contact_number: "0921 555 0800" }),
  person("angel", "Angel", "Santos", { contact_number: "0922 555 0900", birthdate: "2010-03-04" }),
  person("jp", "John", "Dizon", { nickname: "JP", contact_number: "0923 555 1000", birthdate: "2010-03-04" }),
  person("angela", "Ma. Angela", "Uy", { birthdate: "2009-09-09" }),
  person("junior", "Jose", "Mercado Jr.", { contact_number: "0924 555 1100", birthdate: "2008-04-04" }),
  person("cali", "Kristine", "Ong", { contact_number: "+1 (415) 555-2671" }),
  person("old-ana", "Ana", "Vela", { contact_number: "0925 555 1200" }),
  person("ana", "Ana", "Vela", { contact_number: "0925 555 1200", birthdate: "2007-07-07" }),
]

/** The one query it makes: everybody, a page at a time. */
const database = {
  from: () => ({ select: () => ({ order: () => ({ range: () => ({ returns: async () => ({ data: ON_FILE, error: null }) }) }) }) }),
} as unknown as SupabaseClient

async function look(typed: TypedPerson) {
  const found = await findLookalikes(database, typed)
  return { ask: found.map((one) => one.id), same: found.filter((one) => one.same).map((one) => one.id) }
}

describe("someone who may be on file already", () => {
  it("is asked about at the door, whatever name they gave", async () => {
    for (const [firstName, lastName, who] of [
      ["Joshua", "Magno", "joshua"],
      ["Josh", "Magno", "joshua"],
      ["Jhoshua", "Magno", "joshua"],
      ["josh", "MAGNO", "joshua"],
      ["Aly", "Concepcion", "alyssa"],
      ["Tricia", "Delrosario", "tricia"],
      ["Nino", "Santos", "nino"],
    ]) {
      expect((await look({ firstName, lastName })).ask, `${firstName} ${lastName}`).toEqual([who])
    }
  })

  it("isn't everybody with the same surname", async () => {
    expect((await look({ firstName: "Jasmine", lastName: "Reyes" })).ask).toEqual([])
    expect((await look({ firstName: "Bea", lastName: "Santos" })).ask).toEqual([])
  })

  it("is taken for the same person only when two things agree", async () => {
    // The number and the name they go by.
    expect((await look({ firstName: "Josh", lastName: "M", contactNumber: "+63 917 555 0101" })).same).toEqual(["joshua"])
    expect((await look({ firstName: "Nino", lastName: "Santos", contactNumber: "0918-555-0400" })).same).toEqual(["nino"])
    // The whole name and the birthday, without any number.
    expect((await look({ firstName: "Jomar", lastName: "Reyes", birthdate: "2006-03-04" })).same).toEqual(["jomar"])
    // A name alone, or a number alone, is only worth asking about.
    expect((await look({ firstName: "Jomar", lastName: "Reyes" })).same).toEqual([])
    expect(await look({ firstName: "Bea", lastName: "Magno", contactNumber: "0917 555 0101" })).toEqual({ ask: ["joshua"], same: [] })
  })

  it("is found again by a parent's number, for a child without a phone", async () => {
    const card = { firstName: "Totoy", lastName: "Ramos", birthdate: "2014-03-02", guardianNumber: "0918 222 3333" }
    expect((await look(card)).same).toEqual(["totoy"])
    // His sister, with the same mother.
    expect((await look({ ...card, firstName: "Mika", birthdate: "2012-09-09" })).same).toEqual([])
  })

  it("is not a brother or a twin with nearly the same name and the same phone", async () => {
    const family = { lastName: "Lim", contactNumber: "0920 555 0700", guardianNumber: "0920 555 0700" }
    const brother = await look({ ...family, firstName: "John Mark", birthdate: "2011-11-11" })
    expect(brother.same).toEqual([])
    expect(brother.ask).toContain("paul")
    // Mara's twin.
    expect((await look({ ...family, firstName: "Maya", birthdate: "2012-12-12" })).same).toEqual([])
    // And each of them is still found.
    expect((await look({ ...family, firstName: "John Paul", birthdate: "2010-10-10" })).same).toEqual(["paul"])
    expect((await look({ ...family, firstName: "Mara", birthdate: "2012-12-12" })).same).toEqual(["mara"])
  })

  it("may leave out half of a double name", async () => {
    expect((await look({ firstName: "Hannah", lastName: "Sy", contactNumber: "0921 555 0800", birthdate: "2009-01-01" })).same).toEqual(["hannah"])
  })

  it("is not their father, who has the same name and lends them his phone", async () => {
    const son = { firstName: "Ramon", lastName: "Cruz", birthdate: "2010-05-05", contactNumber: "0917 555 0909" }
    expect(await look(son)).toEqual({ ask: ["senior"], same: [] })
  })

  it("is not a cousin with the same first name, on their grandmother's phone", async () => {
    const cousin = { firstName: "Angel", lastName: "Cruz", birthdate: "2012-08-09", contactNumber: "0922 555 0900" }
    expect(await look(cousin)).toEqual({ ask: ["angel"], same: [] })
    // Married since, or typing only an initial, she's still herself.
    expect((await look({ ...cousin, birthdate: "2010-03-04" })).same).toEqual(["angel"])
    expect((await look({ ...cousin, lastName: "S", birthdate: null })).same).toEqual(["angel"])
  })

  it("is not a brother who shortens his name the same way", async () => {
    const brother = { firstName: "John", lastName: "Dizon", nickname: "JM", birthdate: "2012-08-09", contactNumber: "0923 555 1000" }
    expect((await look(brother)).same).toEqual([])
    expect((await look({ ...brother, nickname: "JP", birthdate: "2010-03-04" })).same).toEqual(["jp"])
  })

  it("may leave out the first half of a name, or put Jr. where it likes", async () => {
    expect((await look({ firstName: "Angela", lastName: "Uy", birthdate: "2009-09-09" })).same).toEqual(["angela"])
    expect(await look({ firstName: "Angela", lastName: "Uy" })).toEqual({ ask: ["angela"], same: [] })
    for (const [firstName, lastName] of [["Jose", "Mercado"], ["Jose Jr", "Mercado"], ["Jose", "Mercado, Jr."]]) {
      expect((await look({ firstName, lastName, birthdate: "2008-04-04", contactNumber: "0924 555 1100" })).same, `${firstName} ${lastName}`).toEqual(["junior"])
    }
    // With no birthday to go by, he may be the father.
    expect((await look({ firstName: "Jose", lastName: "Mercado", contactNumber: "0924 555 1100" })).same).toEqual([])
  })

  it("is found by a number from abroad", async () => {
    expect((await look({ firstName: "Kristine", lastName: "Ong", contactNumber: "+1 415 555 2671" })).same).toEqual(["cali"])
  })

  it("is the one who fits best, when there are two", async () => {
    const typed = { firstName: "Ana", lastName: "Vela", birthdate: "2007-07-07", contactNumber: "0925 555 1200" }
    expect((await look(typed)).same).toEqual(["ana", "old-ana"])
  })
})

describe("an email that's already on file", () => {
  const mark = person("mark", "Mark", "Villar", { birthdate: "2000-03-04", contact_number: "0917 700 0006" })

  it("is theirs when the name fits, and otherwise somebody else's in the family", () => {
    expect(isSamePerson(mark, { firstName: "Mark", lastName: "Villar" })).toBe(true)
    expect(isSamePerson(mark, { firstName: "Mark", lastName: "Tuazon", birthdate: "2004-08-09" })).toBe(false)
    expect(isSamePerson(mark, { firstName: "Mark", lastName: "Villar", birthdate: "2020-08-09" })).toBe(false)
    expect(isSamePerson(mark, { firstName: "Bea", lastName: "Villar" })).toBe(false)
  })
})
