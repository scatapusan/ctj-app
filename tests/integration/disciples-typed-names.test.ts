import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp, withId } from "./app"
import type { DisciplesResponse, PersonDetail } from "@/lib/api-types"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as confirmPin } from "@/app/api/admin/confirm-pin/route"
import { PATCH as retype } from "@/app/api/admin/disciples/names/route"
import { GET as disciples } from "@/app/api/admin/disciples/route"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as person } from "@/app/api/admin/members/[id]/route"

/** The names people typed on their profiles, before anyone connected them. */
const app = startApp()
const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
const PINS = { Paolo: ["core@example.com", "1357"], Andrea: ["admin@example.com", "2468"] }
async function as(leader: keyof typeof PINS) {
  clearCookies()
  const [email, pin] = PINS[leader]
  await login(request("POST", { email, pin }))
  await confirmPin(request("POST", { pin }))
}
const write = async (first: string, column: string, text: string | null) => app.sql(`update members set ${column} = $2 where id = $1`, [await id(first), text])
const wroteBy = async (first: string) => {
  const who = await id(first)
  return ((await reply(await disciples())).body as DisciplesResponse).people.find((one) => one.memberId === who)!.wrote
}
const pageOf = async (first: string) => (await reply(await person(request("GET"), withId(await id(first))))).body as PersonDetail

const COLUMNS = ["discipler_name", "disciples", "prospect_disciples", "lifeline_leader"]
beforeEach(() => __resetRateLimit())
afterEach(async () => {
  for (const first of ["Bea", "Luis"]) for (const column of COLUMNS) await write(first, column, null)
})

describe("who somebody hopes to disciple", () => {
  it("is never told to that person, not when it's only typed, and not to a leader", async () => {
    await write("Bea", "prospect_disciples", "Aly, Den Aguinaldo, Paolo")
    await as("Paolo")
    const [everything, page] = [JSON.stringify((await reply(await disciples())).body), await pageOf("Bea")]
    expect((await wroteBy("Bea")).prospects).toBe("Aly\nDen Aguinaldo")
    expect(page.member.prospect_disciples).toBe("Aly\nDen Aguinaldo")
    // Nowhere else in it either, whatever it's called there.
    expect(everything).not.toMatch(/Aguinaldo, Paolo/)
    expect(JSON.stringify(page)).not.toMatch(/Aguinaldo, Paolo/)
    // The others can help her connect it.
    await as("Andrea")
    expect((await wroteBy("Bea")).prospects).toBe("Aly\nDen Aguinaldo\nPaolo")
    expect((await pageOf("Bea")).member.prospect_disciples).toBe("Aly\nDen Aguinaldo\nPaolo")
  })

  it("leaves no list behind when the reader was the only one on it", async () => {
    await write("Bea", "prospect_disciples", "Kuya Pao M.")
    await as("Paolo")
    expect((await wroteBy("Bea")).prospects).toBeNull()
    expect((await pageOf("Bea")).member.prospect_disciples).toBeNull()
  })

  it("is still all there on one's own page, whoever's name is like one's own", async () => {
    await write("Paolo", "prospect_disciples", "Pao Reyes, Tim")
    await as("Paolo")
    expect((await wroteBy("Paolo")).prospects).toBe("Pao Reyes, Tim")
    expect((await pageOf("Paolo")).member.prospect_disciples).toBe("Pao Reyes, Tim")
    await write("Paolo", "prospect_disciples", null)
  })
})

describe("a box that says there's nobody", () => {
  it("has no name in it to connect", async () => {
    await as("Paolo")
    for (const nobody of ["none", "N/A", "wala", "wala pa", "wala pa po", "None yet"]) {
      await write("Luis", "discipler_name", nobody)
      await write("Luis", "lifeline_leader", nobody)
      expect(await wroteBy("Luis"), nobody).toMatchObject({ discipler: null, lifelineLeader: null })
    }
    await write("Luis", "discipler_name", " Ate Andi ")
    expect((await wroteBy("Luis")).discipler).toBe("Ate Andi")
  })
})

describe("nobody", () => {
  const say = async (first: string, box: string, name: string, there: boolean) =>
    (await retype(request("PATCH", { names: [{ memberId: await id(first), box, name }], there }))).status
  const typed = async (first: string) => (await app.sql(`select ${COLUMNS.join(", ")} from members where id = $1`, [await id(first)]))[0]

  it("takes that one name off their profile, and Undo puts it back, however often either is sent", async () => {
    await as("Paolo")
    await write("Luis", "discipler_name", "mama ko")
    await write("Luis", "disciples", "Carl D.\nRaf\nKuya Nonoy")
    for (let i = 0; i < 2; i++) expect(await say("Luis", "discipler", "mama ko", false)).toBe(200)
    for (let i = 0; i < 2; i++) expect(await say("Luis", "disciples", "Raf", false)).toBe(200)
    expect(await typed("Luis")).toMatchObject({ discipler_name: null, disciples: "Carl D.\nKuya Nonoy" })
    expect(await wroteBy("Luis")).toMatchObject({ discipler: null, disciples: "Carl D.\nKuya Nonoy" })
    for (let i = 0; i < 2; i++) expect(await say("Luis", "discipler", "mama ko", true)).toBe(200)
    for (let i = 0; i < 2; i++) expect(await say("Luis", "disciples", "Raf", true)).toBe(200)
    expect(await typed("Luis")).toMatchObject({ discipler_name: "mama ko", disciples: "Carl D.\nKuya Nonoy\nRaf" })
  })

  it("doesn't touch what they've written since, on a page that's a minute old", async () => {
    await as("Paolo")
    await write("Luis", "discipler_name", "Ate Bea")
    await write("Luis", "lifeline_leader", "Kuya Pao")
    expect(await say("Luis", "discipler", "mama ko", false)).toBe(200)
    expect(await say("Luis", "lifelineLeader", "Kuya Nonoy", true)).toBe(200)
    expect(await typed("Luis")).toMatchObject({ discipler_name: "Ate Bea", lifeline_leader: "Kuya Pao" })
  })

  it("keeps a name on a list that this leader can't see", async () => {
    await write("Bea", "prospect_disciples", "Aly, Den, Paolo")
    await as("Paolo")
    expect((await wroteBy("Bea")).prospects).toBe("Aly\nDen")
    await say("Bea", "prospects", "Aly", false)
    expect((await typed("Bea")).prospect_disciples).toBe("Den\nPaolo")
  })

  it("isn't an edit of their details: birthdays from the old app are told apart by that date", async () => {
    await as("Paolo")
    await write("Luis", "discipler_name", "mama ko")
    const changedAt = async () => (await app.sql("select updated_at from members where id = $1", [await id("Luis")]))[0].updated_at
    const before = await changedAt()
    await say("Luis", "discipler", "mama ko", false)
    expect(await changedAt()).toEqual(before)
  })

  it("can be said about several people at once, by leaders only, and only about these boxes", async () => {
    await write("Luis", "lifeline_leader", "Kuya Nonoy")
    await write("Bea", "lifeline_leader", "kuya nonoy")
    const names = [
      { memberId: await id("Luis"), box: "lifelineLeader", name: "Kuya Nonoy" },
      { memberId: await id("Bea"), box: "lifelineLeader", name: "kuya nonoy" },
    ]
    clearCookies()
    expect((await retype(request("PATCH", { names, there: false }))).status).toBe(403)
    await as("Andrea")
    for (const nonsense of [
      {}, { names, there: "no" }, { names: [], there: false }, { names: "all", there: false }, { names: [null], there: false },
      { names: [{ ...names[0], box: "pin" }], there: false }, { names: [{ ...names[0], box: "toString" }], there: true }, { names: [{ ...names[0], name: "" }], there: true },
    ]) {
      expect((await retype(request("PATCH", nonsense))).status, JSON.stringify(nonsense)).toBe(400)
    }
    expect((await retype(request("PATCH", { names, there: false }))).status).toBe(200)
    expect([(await typed("Luis")).lifeline_leader, (await typed("Bea")).lifeline_leader]).toEqual([null, null])
  })
})
