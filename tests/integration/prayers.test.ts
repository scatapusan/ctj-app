import { beforeEach, describe, expect, it, vi } from "vitest"

let cookiesRead = 0
vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return {
    cookies: async () => {
      cookiesRead++
      return jar
    },
  }
})

import { clearCookies, reply, request, startApp } from "./app"
import { addDays, manilaDay } from "@/lib/manila"
import { newId } from "@/lib/new-id"
import type { LeaderPrayer, LeaderPrayersResponse, MyPrayersResponse, Place, PrayerKey, Reason, WallResponse } from "@/lib/prayer-types"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as log } from "@/app/api/admin/log/route"
import { DELETE as deleteThem, GET as toRead, PATCH as put, POST as fromLeaders } from "@/app/api/admin/prayers/route"
import { GET as waiting } from "@/app/api/admin/prayers/waiting/route"
import { POST } from "@/app/api/prayers/route"

/** Each is the same address, with what to do in the body. */
const does = (what: string) => async (asked: Request) =>
  POST(new Request(asked.url, { method: "POST", headers: asked.headers, body: JSON.stringify({ ...(await asked.json().catch(() => null)), do: what }) }))
const mine = does("mine")
const write = does("write")
const addUpdate = does("update")
const takeDown = does("take down")
const wall = () => does("wall")(request("POST", {}))
const prayed = async (asked: Request) => does((await asked.clone().json().catch(() => null))?.takeBack ? "not after all" : "prayed")(asked)

const app = startApp()
const today = manilaDay()

const asCore = () => login(request("POST", { email: "core@example.com", pin: "1357" }))
const asAdmin = () => login(request("POST", { email: "admin@example.com", pin: "2468" }))

/** Somebody writes one on their phone, and the phone keeps the key. */
async function writes(words: string, more: Record<string, unknown> = {}): Promise<PrayerKey> {
  const form = { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words, ...more }
  const { status, body } = await reply(await write(request("POST", form)))
  expect(status, JSON.stringify(body)).toBe(200)
  return { id: form.id, key: form.key }
}
async function adds({ id, key }: PrayerKey, words: string, more: Record<string, unknown> = {}) {
  const form = { id: newId(), prayerId: id, key, phone: newId(), words, ...more }
  return { id: form.id, ...(await reply(await addUpdate(request("POST", form)))) }
}
const onTheWall = async () => ((await reply(await wall())).body as WallResponse).prayers
const onThePhone = async (...keys: PrayerKey[]) => ((await reply(await mine(request("POST", { keys })))).body as MyPrayersResponse).prayers
const forLeaders = async () => ((await reply(await toRead())).body as LeaderPrayersResponse).prayers
const asLeadersSee = async (id: string) => (await forLeaders()).find((one) => one.id === id)!

/** What a leader's screen sends: everything in it that nobody has read goes to `place`. */
const decision = (prayer: LeaderPrayer, place: Place, { reason = null, words }: { reason?: Reason | null; words?: string } = {}) => ({
  id: prayer.id,
  saw: prayer.reason,
  reason,
  parts: [prayer, ...prayer.updates]
    .filter((part) => part.place === "waiting")
    .map((part) => ({ id: part.id, was: part.place, place, ...(words !== undefined && { words }) })),
})
const decide = async (...args: Parameters<typeof decision>) => reply(await put(request("PATCH", decision(...args))))
const putOnTheWall = async ({ id }: PrayerKey) => expect((await decide(await asLeadersSee(id), "wall")).status).toBe(200)

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await app.sql("delete from prayers")
  await app.sql("delete from auth_throttle")
})

describe("a prayer without a name", () => {
  it("goes from a phone to a leader to the wall, and only the phone hears how many prayed", async () => {
    const key = await writes("For my mama's operation on Monday")
    expect(await onTheWall()).toEqual([])
    expect(await onThePhone(key)).toMatchObject([{ place: "waiting", prayed: 0 }])

    await asCore()
    await putOnTheWall(key)
    const [shown] = await onTheWall()
    expect(shown).toEqual({ id: key.id, kind: "ask", words: "For my mama's operation on Monday", day: today, fromLeaders: false, updates: [] })

    for (let i = 0; i < 3; i++) await prayed(request("POST", { id: key.id }))
    await prayed(request("POST", { id: key.id, takeBack: true }))
    expect(await onThePhone(key)).toMatchObject([{ place: "wall", reason: null, prayed: 2 }])
    expect(JSON.stringify(await onTheWall())).not.toMatch(/prayed|audience|place|reason|hash/)
  })

  it("is written, read and prayed for without anyone looking at a cookie", async () => {
    await asCore()
    cookiesRead = 0
    const key = await writes("For peace at home")
    await adds(key, "It's quieter now")
    await onTheWall()
    await onThePhone(key)
    await prayed(request("POST", { id: key.id }))
    await takeDown(request("DELETE", key))
    expect(cookiesRead).toBe(0)
  })

  it("leaves nothing behind that says who, from where or at what time", async () => {
    const [ip, phone] = ["203.0.113.7", newId()]
    const key = { id: newId(), key: newId() }
    await write(request("POST", { ...key, phone, kind: "ask", audience: "everyone", words: "For my exams" }, { ip }))
    await addUpdate(request("POST", { id: newId(), prayerId: key.id, key: key.key, phone, words: "I passed!" }, { ip }))
    const stored = JSON.stringify([await app.sql("select * from prayers"), await app.sql("select * from prayer_updates"), await app.sql("select * from auth_throttle")])
    for (const secret of [ip, phone, key.key]) expect(stored).not.toContain(secret)

    // Not even a number: next to a check-in it could say who was writing.
    expect(await app.sql("select key from auth_throttle where key not like 'login%'")).toEqual([])
  })

  it("can't be dated by what Postgres notes on every row", async () => {
    const lastWritten = async (table: string) => new Set((await app.sql<{ xmin: string }>(`select xmin::text from ${table}`)).map((one) => one.xmin))
    const checksIn = () => app.sql("update attendance set status = status where id = (select id from attendance limit 1) returning xmin::text")
    const keys = []
    for (let i = 0; i < 4; i++) {
      await checksIn()
      keys.push(await writes(`Number ${i}`))
      await adds(keys[i], `More about ${i}`)
    }
    // They all look as if they had been written this very moment, and again whenever somebody looks.
    const now = await lastWritten("prayers")
    expect(now.size).toBe(1)
    expect(await lastWritten("prayer_updates")).toEqual(now)
    await onTheWall()
    const later = await lastWritten("prayers")
    expect(later.size).toBe(1)
    expect(later).not.toEqual(now)

    // Nor by the order they lie in.
    const orders = new Set<string>()
    for (let i = 0; i < 12; i++) {
      await onTheWall()
      orders.add((await app.sql<{ words: string }>("select words from prayers order by ctid")).map((one) => one.words).join())
    }
    expect(orders.size).toBeGreaterThan(3)
  })

  it("looks the same as reading in the log of the database, address, method and size", async () => {
    const real = globalThis.fetch
    const seen = new Set<string>()
    const watching = vi.spyOn(globalThis, "fetch").mockImplementation((url, options) => {
      seen.add(`${options?.method} ${url} ${Buffer.byteLength(String(options?.body ?? ""))}`)
      return real(url, options)
    })
    const key = await writes("Something nobody else knows, and it's a long one. ".repeat(10))
    await adds(key, "News")
    await onTheWall()
    await onThePhone(key)
    await prayed(request("POST", { id: key.id }))
    await takeDown(request("DELETE", key))
    watching.mockRestore()
    expect([...seen]).toEqual([expect.stringMatching(/^POST http\S+\/rest\/v1\/rpc\/praying 4096$/)])
  })

  it("never gets into a log, not even when the database refuses it", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {})
    await app.sql("alter table prayers add constraint no_secrets check (words not like '%secret%')")
    try {
      const { status, body } = await reply(await write(request("POST", { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words: "My secret" })))
      expect(status).toBe(500)
      expect(body.error).toBe("That didn't work. Please try again.")
      expect(logged).toHaveBeenCalled()
      expect(JSON.stringify(logged.mock.calls)).not.toContain("secret")
    } finally {
      await app.sql("alter table prayers drop constraint no_secrets")
      logged.mockRestore()
    }
  })

  it("is still one when the reply got lost and it's sent again", async () => {
    const form = { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words: "For my papa" }
    await write(request("POST", form))
    expect((await write(request("POST", form))).status).toBe(200)
    expect(await app.sql("select id from prayers")).toHaveLength(1)
    // Other words are another prayer. A leader may be reading the first this very minute, and what they
    // read is what they put on the wall. The phone sends these as a new one.
    const another = async () => reply(await write(request("POST", { ...form, words: "Something nobody read" })))
    expect(await another()).toMatchObject({ status: 409, body: { code: "ANOTHER" } })
    await asCore()
    await putOnTheWall(form)
    expect(await another()).toMatchObject({ status: 409, body: { code: "ANOTHER" } })
    expect((await write(request("POST", form))).status).toBe(200)
    expect(await onTheWall()).toMatchObject([{ words: "For my papa" }])
  })

  it("can't be read, changed or taken down with another key, and nobody is told that it's there", async () => {
    const key = await writes("Only mine")
    const guess = { id: key.id, key: newId() }
    const nothing = { id: newId(), key: newId() }
    expect(await onThePhone(guess, nothing)).toEqual([])
    expect(await reply(await takeDown(request("DELETE", guess)))).toEqual(await reply(await takeDown(request("DELETE", nothing))))
    const [added, addedToNothing] = [await adds(guess, "Hacked"), await adds(nothing, "Hacked")]
    expect([added.status, added.body]).toEqual([addedToNothing.status, addedToNothing.body])
    expect((await write(request("POST", { ...guess, phone: newId(), kind: "ask", audience: "everyone", words: "Hacked" }))).status).toBe(200)
    expect(await onThePhone(key)).toMatchObject([{ words: "Only mine", updates: [] }])
  })

  it("goes away for good when whoever wrote it takes it down", async () => {
    const key = await writes("Not anymore")
    await adds(key, "Really")
    await takeDown(request("DELETE", key))
    expect(await app.sql("select id from prayers union all select id from prayer_updates")).toEqual([])
    // A second tap, or a lost reply.
    expect((await takeDown(request("DELETE", key))).status).toBe(200)
  })

  it("isn't a way to reach anyone", async () => {
    for (const words of ["", "add me example.com/juan", "0917 123 4567", "me@example.com", "x".repeat(601)]) {
      const { status, body } = await reply(await write(request("POST", { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words })))
      expect(status, words).toBe(400)
      expect(body.error).toMatch(/^[A-Z].+\.$/)
    }
    for (const bad of [{ kind: "gossip" }, { audience: "nobody" }, { key: "1234" }, { id: "1" }, { phone: null }, { words: ["Hi"] }]) {
      expect((await write(request("POST", { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words: "Hi", ...bad }))).status).toBe(400)
    }
    expect((await write(new Request("http://localhost/", { method: "POST", body: "null" }))).status).toBe(400)
    expect(await app.sql("select id from prayers")).toEqual([])
  })

  it("goes away 30 days after its last word, from the wall and from the database", async () => {
    await asCore()
    const [old, updated] = [await writes("Old"), await writes("Old, with news")]
    await putOnTheWall(old)
    await putOnTheWall(updated)
    await app.sql("update prayers set written_on = $1, last_day = $2", [addDays(today, -30), today])
    // The thirtieth day is still a day.
    expect(await onTheWall()).toHaveLength(2)
    await adds(updated, "There's news")
    await app.sql("update prayers set last_day = $1 where id = $2", [addDays(today, -1), old.id])

    expect((await onTheWall()).map((one) => one.id)).toEqual([updated.id])
    expect(await onThePhone(old)).toEqual([])
    expect((await forLeaders()).map((one) => one.id)).toEqual([updated.id])
    await vi.waitFor(async () => expect(await app.sql("select id, last_day::text from prayers")).toEqual([{ id: updated.id, last_day: addDays(today, 30) }]))
  })
})

describe("rough limits", () => {
  const times = (n: number) => Array.from({ length: n }, (_, i) => i)
  const status = async (more: Record<string, unknown>, ip: string) =>
    (await write(request("POST", { id: newId(), key: newId(), phone: newId(), kind: "ask", audience: "everyone", words: "For my exams", ...more }, { ip }))).status

  it("stop one phone, not the hall around it, and never someone who needs help", async () => {
    const phone = newId()
    for (const i of times(15)) expect(await status({ phone }, "10.9.9.9"), `${i}`).toBe(200)
    expect(await status({ phone }, "10.9.9.9")).toBe(429)
    expect(await status({}, "10.9.9.9")).toBe(200)
    expect(await status({ phone, words: "I want to die" }, "10.9.9.9")).toBe(200)
  })

  it("stop one address in the end, and all of them when too many wait to be read", async () => {
    await app.sql("insert into prayers (words, key_hash, written_on, last_day) select 'junk', 'x', $1, $2 from generate_series(1, 199)", [today, addDays(today, 30)])
    expect(await status({}, "10.8.8.8")).toBe(200)
    expect(await status({}, "10.8.8.8")).toBe(429)
    // Never someone who needs help, however much junk there is.
    await app.sql("insert into prayers (words, key_hash, written_on, last_day) select 'junk', 'x', $1, $2 from generate_series(1, 400)", [today, addDays(today, 30)])
    expect(await status({ words: "Binubugbog po ako" }, "10.8.8.8")).toBe(200)

    await app.sql("delete from prayers")
    for (const i of times(97)) expect(await status({}, "10.8.8.8"), `${i}`).toBe(200)
    expect(await status({}, "10.8.8.8")).toBe(429)
    // Saying so doesn't make room for a script.
    expect(await status({ words: "Binubugbog po ako" }, "10.8.8.8")).toBe(429)
    expect(await status({}, "10.8.8.7")).toBe(200)
  })
})

describe("updates", () => {
  it("stay in the order they were written in, also on one day", async () => {
    const prayer = await writes("My lola's operation")
    const said = ["She's going in now", "It went well", "She's awake", "She ate something", "She's home"]
    for (const words of said) await adds(prayer, words)
    expect((await onThePhone(prayer))[0].updates.map(({ words }: { words: string }) => words)).toEqual(said)
  })

  it("are read first too, and then bring the prayer back to the top", async () => {
    await asCore()
    const [first, second] = [await writes("For my lola"), await writes("For my dog")]
    await putOnTheWall(first)
    await putOnTheWall(second)
    await app.sql("update prayers set written_on = $1", [addDays(today, -12)])
    await app.sql("update prayers set written_on = $1 where id = $2", [addDays(today, -3), second.id])
    expect((await onTheWall()).map((one) => one.id)).toEqual([second.id, first.id])

    const { id } = await adds(first, "She's home!", { answered: true })
    expect((await onTheWall()).at(-1)).toMatchObject({ id: first.id, updates: [] })
    expect(await onThePhone(first)).toMatchObject([{ place: "wall", updates: [{ words: "She's home!", place: "waiting" }] }])
    expect(await asLeadersSee(first.id)).toMatchObject({ place: "wall", updates: [{ id, place: "waiting" }] })

    await putOnTheWall(first)
    expect((await onTheWall())[0]).toMatchObject({ id: first.id, day: addDays(today, -12), updates: [{ words: "She's home!", answered: true, day: today }] })
  })

  it("are still one when they're sent twice", async () => {
    const prayer = await writes("For my exam")
    const form = { id: newId(), prayerId: prayer.id, key: prayer.key, phone: newId(), words: "I pased", answered: false }
    await addUpdate(request("POST", form))
    expect((await addUpdate(request("POST", form))).status).toBe(200)
    expect(await onThePhone(prayer)).toMatchObject([{ updates: [{ words: "I pased", answered: false }] }])
    await asCore()
    await putOnTheWall(prayer)
    expect((await addUpdate(request("POST", form))).status).toBe(200)
    expect(await reply(await addUpdate(request("POST", { ...form, words: "And my sister too" })))).toMatchObject({ status: 409, body: { code: "ANOTHER" } })
  })
})

describe("for leaders", () => {
  it("doesn't come in the order they were written, because that would say who was first", async () => {
    for (let i = 0; i < 6; i++) await writes(`Number ${i}`)
    await asCore()
    const ids = (await forLeaders()).map((one) => one.id)
    expect(ids).toEqual([...ids].sort())
  })

  it("comes without the count and the fingerprint, and only after a PIN", async () => {
    await writes("Only for you", { audience: "leaders" })
    expect((await toRead()).status).toBe(403)
    await asCore()
    const text = JSON.stringify((await reply(await toRead())).body)
    expect(text).toContain("Only for you")
    expect(text).not.toMatch(/prayed|hash|last_day|lastDay/)

    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 13 * 60 * 60 * 1000 })
    try {
      const { status, body } = await reply(await toRead())
      expect([status, body.code]).toEqual([401, "PIN_NEEDED"])
      // The menu's number doesn't need one.
      expect(await reply(await waiting())).toEqual({ status: 200, body: { waiting: 1, serious: false } })
    } finally {
      vi.useRealTimers()
    }
  })

  it("can take out a name, keep it among themselves, or put it back to be read", async () => {
    await asCore()
    const key = await writes("For Kyla's exam")
    await decide(await asLeadersSee(key.id), "wall", { words: "For a friend's exam", reason: "names" })
    expect(await onTheWall()).toMatchObject([{ words: "For a friend's exam" }])
    expect(await onThePhone(key)).toMatchObject([{ words: "For a friend's exam", place: "wall", reason: "names" }])
    expect(await asLeadersSee(key.id)).toMatchObject({ readBy: "Pao" })

    // Undo: the same thing the other way around, with the words as they were.
    const back = { id: key.id, saw: "names", reason: null, parts: [{ id: key.id, was: "wall", place: "waiting", words: "For Kyla's exam" }] }
    expect((await put(request("PATCH", back))).status).toBe(200)
    expect(await onTheWall()).toEqual([])
    expect(await asLeadersSee(key.id)).toMatchObject({ words: "For Kyla's exam", place: "waiting", reason: null, readBy: null })

    await decide(await asLeadersSee(key.id), "leaders", { reason: "names" })
    expect(await onTheWall()).toEqual([])
    expect(await onThePhone(key)).toMatchObject([{ place: "leaders", reason: "names" }])
  })

  it("never puts on the wall what was only for the leaders", async () => {
    await asCore()
    const key = await writes("Please don't tell anyone", { audience: "leaders" })
    const { status, body } = await decide(await asLeadersSee(key.id), "wall")
    expect(status).toBe(400)
    expect(body.error).toMatch("only wants the leaders to see it")
    expect(await onTheWall()).toEqual([])
  })

  it("can say that it sounds serious, and the phone that wrote it hears that", async () => {
    await asCore()
    const key = await writes("Hindi ko na po kaya")
    expect(await asLeadersSee(key.id)).toMatchObject({ serious: true })
    expect((await reply(await waiting())).body).toEqual({ waiting: 1, serious: true })
    await decide(await asLeadersSee(key.id), "leaders", { reason: "help" })
    expect(await onThePhone(key)).toMatchObject([{ place: "leaders", reason: "help" }])
    // It has been read, so nothing calls for attention anymore.
    expect((await reply(await waiting())).body).toEqual({ waiting: 0, serious: false })
  })

  it("can say so about an update, and the prayer stays where people are praying for it", async () => {
    await asCore()
    const key = await writes("For my family")
    await putOnTheWall(key)
    await adds(key, "I don't want to live anymore")
    await decide(await asLeadersSee(key.id), "leaders", { reason: "help" })
    expect(await onTheWall()).toMatchObject([{ words: "For my family", updates: [] }])
    expect(await onThePhone(key)).toMatchObject([{ place: "wall", reason: "help", updates: [{ place: "leaders" }] }])

    // Not serious after all: the prayer stays put, and the phone no longer shows where to get help.
    await put(request("PATCH", { id: key.id, saw: "help", reason: null, parts: [{ id: key.id, was: "wall", place: "wall" }] }))
    expect(await onThePhone(key)).toMatchObject([{ place: "wall", reason: null }])
  })

  it("are told when another leader was quicker", async () => {
    const key = await writes("For my brother")
    await asCore()
    const paoloSaw = await asLeadersSee(key.id)
    await asAdmin()
    await decide(await asLeadersSee(key.id), "leaders", { reason: "help" })

    await asCore()
    const late = await decide(paoloSaw, "wall")
    expect(late.status).toBe(409)
    expect(late.body).toMatchObject({ code: "CHANGED", error: "Andi has marked this as serious.", prayer: { place: "leaders", reason: "help" } })
    expect(await onTheWall()).toEqual([])

    // Keeping it with the leaders is where it is already, but it would have taken the help away.
    expect((await decide(paoloSaw, "leaders")).body).toMatchObject({ code: "CHANGED" })
    // Two who agree have nothing to sort out. Nor does a tap that's sent twice.
    expect((await decide(paoloSaw, "leaders", { reason: "help" })).status).toBe(200)

    await takeDown(request("DELETE", key))
    expect((await decide(paoloSaw, "wall")).body).toMatchObject({ code: "GONE" })
  })

  it("can't put on the wall, from an old list, what has been marked as serious since", async () => {
    await asCore()
    const key = await writes("For my family")
    await decide(await asLeadersSee(key.id), "leaders")
    const oldList = await asLeadersSee(key.id)
    await put(request("PATCH", { id: key.id, saw: null, reason: "help", parts: [{ id: key.id, was: "leaders", place: "leaders" }] }))
    const late = await reply(await put(request("PATCH", { id: key.id, saw: oldList.reason, reason: null, parts: [{ id: key.id, was: "leaders", place: "wall" }] })))
    expect(late.body).toMatchObject({ code: "CHANGED", error: "Pao has marked this as serious." })
    expect(await onTheWall()).toEqual([])
  })

  it("never puts an update on the wall that came in while they were reading", async () => {
    await asCore()
    const key = await writes("For my sister")
    const paoloSaw = await asLeadersSee(key.id)
    await adds(key, "Her name is Bea")
    await decide(paoloSaw, "wall")
    expect(await onTheWall()).toMatchObject([{ words: "For my sister", updates: [] }])
    expect((await reply(await waiting())).body.waiting).toBe(1)
  })

  it("can clear forty at once, but not what another leader has read", async () => {
    await asCore()
    const junk = await Promise.all(Array.from({ length: 40 }, (_, i) => writes(`junk ${i}`)))
    await putOnTheWall(junk[0])
    const { status, body } = await reply(await deleteThem(request("DELETE", { prayers: junk.map((one) => one.id), was: "waiting" })))
    expect([status, body]).toEqual([200, { ok: true, left: 1 }])
    expect((await forLeaders()).map((one) => one.id)).toEqual([junk[0].id])

    // An update by itself, and the prayer stays.
    const { id } = await adds(junk[0], "more junk")
    await deleteThem(request("DELETE", { updates: [id], was: "waiting" }))
    expect(await asLeadersSee(junk[0].id)).toMatchObject({ place: "wall", updates: [] })
    expect((await deleteThem(request("DELETE", { prayers: [], was: "waiting" }))).status).toBe(400)
  })

  it("leaves in the log that some were deleted, and by whom", async () => {
    const [one, two, three] = [await writes("About a leader"), await writes("a"), await writes("b")]
    await asCore()
    await deleteThem(request("DELETE", { prayers: [one.id], was: "waiting" }))
    await deleteThem(request("DELETE", { prayers: [two.id, three.id], was: "waiting" }))
    await asAdmin()
    const { entries } = (await reply(await log())).body
    expect(entries.slice(0, 2).map((entry: { action: string }) => entry.action)).toEqual(["delete_prayers", "delete_prayer"])
    expect(JSON.stringify(entries)).not.toContain("About a leader")
  })
})

describe("one from the leaders", () => {
  it("shows at once, on top for a week, and says who it's from", async () => {
    await asCore()
    const [ours, theirs] = [{ id: newId(), kind: "ask", words: "For the retreat this weekend" }, await writes("For my exams")]
    await putOnTheWall(theirs)
    // Twice, because the first answer got lost.
    for (let i = 0; i < 2; i++) expect((await fromLeaders(request("POST", ours))).status).toBe(200)
    expect(await app.sql("select from_leaders, read_by from prayers where id = $1", [ours.id])).toEqual([{ from_leaders: true, read_by: null }])
    await app.sql("update prayers set written_on = $1 where id = $2", [addDays(today, -6), ours.id])
    expect((await onTheWall()).map((one) => [one.id, one.fromLeaders])).toEqual([[ours.id, true], [theirs.id, false]])

    await app.sql("update prayers set written_on = $1 where id = $2", [addDays(today, -7), ours.id])
    expect((await onTheWall()).map((one) => one.id)).toEqual([theirs.id, ours.id])

    await fromLeaders(request("POST", { id: newId(), prayerId: ours.id, words: "Everyone is home safe", answered: true }))
    expect((await onTheWall())[0]).toMatchObject({ id: ours.id, updates: [{ words: "Everyone is home safe", answered: true }] })
  })

  it("is for leaders only, and they can't speak for anyone else", async () => {
    const theirs = await writes("For my exams")
    expect((await fromLeaders(request("POST", { id: newId(), kind: "ask", words: "Hello" }))).status).toBe(403)
    await asCore()
    expect((await fromLeaders(request("POST", { id: newId(), prayerId: theirs.id, words: "I passed!" }))).status).toBe(404)
    expect((await fromLeaders(request("POST", { id: newId(), kind: "ask", words: "See example.com" }))).status).toBe(400)
  })
})
