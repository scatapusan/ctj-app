import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import type { PhotosBroughtOver, RepairsResponse } from "@/lib/api-types"
import { addDays } from "@/lib/manila"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as repairs, POST as repair } from "@/app/api/admin/repairs/route"

/** The two leftovers from the old app, when something goes wrong halfway. */
const app = startApp()

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "admin@example.com", pin: "2468" }))
})
afterEach(() => vi.unstubAllGlobals())

describe("moving birthdays, when the database stops answering partway", () => {
  type Person = RepairsResponse["birthdays"]["people"][number]
  const list = async () => ((await reply(await repairs())).body as RepairsResponse).birthdays.people
  const move = async (late: Person[]) =>
    reply(await repair(request("POST", { action: "birthdays", late: Object.fromEntries(late.map((one) => [one.memberId, one.birthdate])) })))
  const birthdays = async () =>
    new Map((await app.sql<{ id: string; day: string }>("select id, birthdate::text as day from members")).map((row) => [row.id, row.day]))

  it("never offers someone the admin had left out as probably wrong again", async () => {
    const people = await list()
    expect(people.length).toBeGreaterThan(5)
    // The first and the last by name are right. The rest get moved, until the third of them.
    const right = [people[0], people.at(-1)!]
    const late = people.slice(1, -1)
    await app.sql(
      `create function boom() returns trigger language plpgsql as $$
         begin if new.id = '${late[2].memberId}' then raise exception 'connection lost'; end if; return new; end $$`,
    )
    await app.sql("create trigger boom before update on members for each row execute function boom()")
    const { status, body } = await move(late)
    await app.sql("drop trigger boom on members")
    expect(status).toBe(500)
    expect(body.error).toMatch(/safe to run it again/)

    // What the screen checks by itself is everyone not marked as changed.
    const left = (await list()).filter((one) => !one.edited)
    expect(left.map((one) => one.memberId).sort()).toEqual(late.slice(2).map((one) => one.memberId).sort())

    // So pressing it again moves everyone once, and leaves the right ones alone.
    expect((await move(left)).body.moved).toBe(left.length)
    const now = await birthdays()
    for (const one of right) expect(now.get(one.memberId)).toBe(one.birthdate)
    for (const one of late) expect(now.get(one.memberId)).toBe(addDays(one.birthdate, 1))
  })
})

describe("bringing the photos over", () => {
  const JPEG = [0xff, 0xd8, 0xff, 0xe0]
  /** Bubble's answer for each address. Everything on this machine still goes through. */
  function bubble(files: Record<string, Response>) {
    const real = globalThis.fetch
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : String(input)
      return url.startsWith("http://127.0.0.1") ? real(input, init) : files[url]
    })
  }

  it("says by name whose photo couldn't be copied, and takes ones too big for a phone to send", async () => {
    const at = (file: string) => `https://abc.cdn.bubble.io/f1/${file}`
    for (const [name, file] of [["Sofia", "gone.jpg"], ["Marco", "big.jpg"], ["Vince", "page.jpg"]]) {
      await app.sql("update members set photo_url = $2 where first_name = $1", [name, at(file)])
    }
    const nineMegabytes = new Uint8Array(9 * 1024 * 1024)
    nineMegabytes.set(JPEG)
    bubble({
      [at("gone.jpg")]: new Response("Not found", { status: 404 }),
      [at("big.jpg")]: new Response(nineMegabytes),
      [at("page.jpg")]: new Response("<html>Sorry</html>"),
    })
    const result = (await reply(await repair(request("POST", { action: "photos" })))).body as PhotosBroughtOver
    expect(result.done).toBe(1)
    expect(result.failed.map((one) => one.name)).toEqual(["Sofia Manalo", "Vince Alcantara"])
    const [{ id }] = await app.sql("select id from members where first_name = 'Sofia'")
    expect(result.failed[0].memberId).toBe(id)
    expect(((await reply(await repairs())).body as RepairsResponse).photos.count).toBe(2)
  })
})
