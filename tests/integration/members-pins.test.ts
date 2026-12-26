import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as setupPin } from "@/app/api/attend/pin-setup/route"
import { POST as openProfile, PUT as saveProfile } from "@/app/api/attend/profile/route"

/**
 * A member's PIN opens their address and their parents' numbers, so knowing one
 * thing about them must never be enough to choose it. And a whole room shares
 * the church Wi-Fi, so people who get it right must never be in each other's way.
 */

const app = startApp()
const BORN = "2010-04-02"

/** Someone who never chose a PIN, unless they're given one. */
async function add(first: string, more: Record<string, unknown> = {}): Promise<string> {
  const row = {
    email: `${first.toLowerCase()}@pins.example.com`,
    first_name: first,
    last_name: "Pinless",
    birthdate: BORN,
    contact_number: "0917 600 1506",
    address: "50 Sampaguita St.",
    privacy_consent_at: new Date().toISOString(),
    ...more,
  }
  const names = Object.keys(row)
  const [{ id }] = await app.sql<{ id: string }>(
    `insert into members (${names.join(", ")}) values (${names.map((_, i) => `$${i + 1}`).join(", ")}) returning id`,
    Object.values(row),
  )
  return id
}
const pinOf = async (id: string) => (await app.sql<{ pin: string }>("select pin from members where id = $1", [id]))[0].pin
const asks = async (memberId: string, mobile?: string) => (await reply(await setupPin(request("POST", { memberId, mobile })))).body
const choose = (memberId: string, answers: Record<string, unknown> = {}, ip?: string) =>
  setupPin(request("POST", { memberId, birthdate: BORN, mobileLast4: "1506", newPin: "4829", ...answers }, { ip }))

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("choosing a first PIN", () => {
  it("is done in person when all we have is the number that found them", async () => {
    const grace = await add("Grace", { birthdate: null })
    expect(await asks(grace, "0917 600 1506")).toEqual({ needed: true, asks: [], askLeader: true })
    // Whoever has her number knows its last four digits.
    expect((await choose(grace)).status).toBe(403)
    expect((await choose(grace, { birthdate: undefined })).status).toBe(403)
    expect(await pinOf(grace)).toBe("1234")
  })

  it("is done in person when all we have is a birthday", async () => {
    for (const [name, contact_number] of [["Noel", null], ["Nora", "no phone yet"]] as const) {
      const id = await add(name, { contact_number })
      expect(await asks(id)).toEqual({ needed: true, asks: [], askLeader: true })
      expect((await choose(id, { mobileLast4: undefined })).status).toBe(403)
      expect(await pinOf(id)).toBe("1234")
    }
  })

  it("takes the birthday and the number together, never one of them", async () => {
    const id = await add("Hana")
    expect(await asks(id)).toEqual({ needed: true, asks: ["birthdate", "mobile"], askLeader: false })
    expect((await choose(id, { mobileLast4: "0000" })).status).toBe(403)
    expect((await choose(id, { mobileLast4: undefined })).status).toBe(403)
    expect((await choose(id, { birthdate: "2010-04-03" })).status).toBe(403)
    expect((await choose(id, { birthdate: undefined })).status).toBe(403)
    expect(await pinOf(id)).toBe("1234")
    expect((await choose(id)).status).toBe(200)
  })

  it("asks a child without a phone for their parent's number", async () => {
    const id = await add("Totoy", { contact_number: null, emergency_contact_number: "0918 222 3333" })
    expect(await asks(id)).toEqual({ needed: true, asks: ["birthdate", "guardianMobile"], askLeader: false })
    expect((await choose(id, { mobileLast4: "1506" })).status).toBe(403)
    expect((await choose(id, { mobileLast4: "3333" })).status).toBe(200)
  })

  it("goes by their own number when there is one, so a sister who shares a mother can't use hers", async () => {
    const id = await add("Kyla", { emergency_contact_number: "0918 222 3333" })
    expect((await choose(id, { mobileLast4: "3333" })).status).toBe(403)
    expect((await choose(id)).status).toBe(200)
  })

  it("takes either of two numbers in one box", async () => {
    for (const [name, mobileLast4] of [["Una", "4444"], ["Dos", "6666"]]) {
      const id = await add(name, { contact_number: "0917 333 4444 / 0928 555 6666" })
      expect((await choose(id, { mobileLast4 })).status).toBe(200)
    }
  })

  it("doesn't ask again for the number they've just typed, and checks it all the same", async () => {
    const id = await add("Tala", { emergency_contact_number: "0918 222 3333" })
    expect((await asks(id, "+63 917-600-1506")).asks).toEqual(["birthdate"])
    // Found by her mother's number: that isn't the one we'd ask about.
    expect((await asks(id, "0918 222 3333")).asks).toEqual(["birthdate", "mobile"])
    expect((await choose(id, { mobileLast4: undefined })).status).toBe(403)
  })
})

describe("guessing at first PINs from one address", () => {
  const ip = "203.0.113.90"

  it("stops after thirty wrong answers, however many people they're spread over", async () => {
    const people = await Promise.all(Array.from({ length: 11 }, (_, i) => add(`Guessed${i}`)))
    const statuses: number[] = []
    for (let i = 0; i < 31; i++) {
      __resetRateLimit() // a different server each time: only the database remembers
      statuses.push((await choose(people[i % 10], { birthdate: "2009-01-01" }, ip)).status)
    }
    expect(statuses.slice(0, 30)).toEqual(Array(30).fill(403))
    expect(statuses[30]).toBe(429)
    // Even the right answers now, from there. Somebody at home isn't affected.
    expect((await choose(people[10], {}, ip)).status).toBe(429)
    expect((await choose(people[10])).status).toBe(200)
  })

  it("never counts a right answer against the room", async () => {
    for (let i = 0; i < 35; i++) {
      __resetRateLimit()
      expect((await choose(await add(`Room${i}`), {}, "203.0.113.91")).status, `person ${i + 1}`).toBe(200)
    }
  })
})

describe("everyone opening their own page on the church Wi-Fi", () => {
  const open = (memberId: string, pin: string, ip: string) => openProfile(request("POST", { memberId, pin }, { ip }))

  it("lets twenty-five people in, and lets each of them save two cards", async () => {
    const ip = "203.0.113.50"
    for (let i = 0; i < 25; i++) {
      __resetRateLimit()
      const id = await add(`Wifi${i}`, { pin: "7351" })
      const save = (member: object) => saveProfile(request("PUT", { memberId: id, pin: "7351", member }, { ip }))
      expect((await open(id, "7351", ip)).status, `person ${i + 1}`).toBe(200)
      expect((await save({ address: "Parang" })).status, `person ${i + 1}`).toBe(200)
      expect((await save({ nickname: "Bibo" })).status, `person ${i + 1}`).toBe(200)
    }
  })

  it("stops someone guessing PINs across the room, and leaves the people themselves alone", async () => {
    const ip = "203.0.113.51"
    const people = await Promise.all(Array.from({ length: 12 }, (_, i) => add(`Target${i}`, { pin: "7351" })))
    const statuses: number[] = []
    for (let i = 0; i < 61; i++) {
      __resetRateLimit()
      statuses.push((await open(people[i % 12], "0101", ip)).status)
    }
    expect(statuses.slice(0, 60)).toEqual(Array(60).fill(401))
    expect(statuses[60]).toBe(429)

    // Twelve more tries from there don't use up anybody's own ten.
    const last = people[11]
    for (let i = 0; i < 12; i++) expect((await open(last, "7351", ip)).status).toBe(429)
    expect((await open(last, "7351", "203.0.113.52")).status).toBe(200)
  })

  it("stops a hundred guesses at one person sent all at once", async () => {
    const id = await add("Onetarget", { pin: "7351" })
    const replies = await Promise.all(Array.from({ length: 40 }, (_, i) => open(id, "0101", `198.51.100.${i}`)))
    expect(replies.filter((one) => one.status === 401)).toHaveLength(10)
    expect(replies.filter((one) => one.status === 429)).toHaveLength(30)
  })
})
