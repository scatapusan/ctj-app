import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import { __resetRateLimit } from "@/lib/rate-limit"
import { DELETE as unlink, POST as link } from "@/app/api/admin/disciples/route"
import { POST as login } from "@/app/api/admin/login/route"

/** Two leaders going through everyone on the same evening. One of them always has a page that's a minute old. */
const app = startApp()
const id = async (first: string) => (await app.sql<{ id: string }>("select id from members where first_name = $1", [first]))[0].id
const disciplerOf = async (first: string) => {
  const [row] = await app.sql<{ first_name: string }>(
    "select m.first_name from disciples d join members m on m.id = d.discipler_id where d.kind = 'disciple' and d.disciple_id = $1",
    [await id(first)],
  )
  return row?.first_name ?? null
}
/** Hannah and Chloe instead of their ids. `insteadOf` is who this leader's page says it is. */
const give = async (discipler: string, disciple: string, insteadOf?: string) =>
  reply(await link(request("POST", { disciplerId: await id(discipler), discipleId: await id(disciple), kind: "disciple", insteadOf: insteadOf && (await id(insteadOf)) })))
const end = async (discipler: string, disciple: string, kind = "disciple") =>
  reply(await unlink(request("DELETE", { disciplerId: await id(discipler), discipleId: await id(disciple), kind })))

beforeEach(async () => {
  clearCookies()
  __resetRateLimit()
  await login(request("POST", { email: "core@example.com", pin: "1357" }))
})
afterEach(async () => void (await app.sql("delete from disciples where disciple_id = $1", [await id("Chloe")])))

describe("a page that's a minute old", () => {
  it("doesn't take a disciple away from another leader, and hears who it is", async () => {
    expect((await give("Hannah", "Chloe")).status).toBe(200)
    // As far as Paolo knows nobody has her yet, or Andrea still does.
    for (const known of [undefined, "Andrea"]) {
      expect(await give("Paolo", "Chloe", known)).toEqual({
        status: 409,
        body: {
          error: "Hannah Pascual disciples them now.",
          code: "SOMEONE_ELSE",
          discipler: { memberId: await id("Hannah"), firstName: "Hannah", lastName: "Pascual", nickname: null },
        },
      })
      expect(await disciplerOf("Chloe")).toBe("Hannah")
    }
    // Now he knows, and says yes. Undo is the other way round.
    expect(await give("Paolo", "Chloe", "Hannah")).toEqual({ status: 200, body: { ok: true, was: await id("Hannah") } })
    expect(await disciplerOf("Chloe")).toBe("Paolo")
    expect((await give("Hannah", "Chloe", "Paolo")).status).toBe(200)
    expect(await disciplerOf("Chloe")).toBe("Hannah")
  })

  it("doesn't leave them with nobody either, or take back what another leader has changed since", async () => {
    await give("Hannah", "Chloe")
    await give("Paolo", "Chloe", "Hannah")
    // On an older page Hannah still disciples her: "Nobody for now", or the Undo of Hannah's.
    expect(await end("Hannah", "Chloe")).toMatchObject({ status: 409, body: { discipler: { firstName: "Paolo" } } })
    expect(await give("Andrea", "Chloe", "Hannah")).toMatchObject({ status: 409, body: { discipler: { firstName: "Paolo" } } })
    expect(await disciplerOf("Chloe")).toBe("Paolo")
    // Paolo's own hope is long gone. Taking it off his old list mustn't end what came of it.
    expect((await end("Paolo", "Chloe", "prospect")).status).toBe(200)
    expect(await disciplerOf("Chloe")).toBe("Paolo")
    expect((await end("Paolo", "Chloe")).status).toBe(200)
    expect(await disciplerOf("Chloe")).toBeNull()
  })

  it("still moves someone whose discipler was taken off in the meantime, and says so for the Undo", async () => {
    expect(await give("Paolo", "Chloe", "Hannah")).toEqual({ status: 200, body: { ok: true, was: null } })
    expect(await disciplerOf("Chloe")).toBe("Paolo")
  })
})

describe("in the same second", () => {
  it("one of them gets the disciple, and all the others hear who", async () => {
    const leaders = ["Hannah", "Paolo", "Andrea", "Bea", "Miguel"]
    for (let round = 0; round < 5; round++) {
      const answers = await Promise.all(leaders.map((one) => give(one, "Chloe")))
      const first = leaders[answers.findIndex(({ status }) => status === 200)]
      expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409, 409])
      expect(await disciplerOf("Chloe")).toBe(first)
      for (const { status, body } of answers) if (status === 409) expect(body.discipler.firstName).toBe(first)
      expect((await end(first, "Chloe")).status).toBe(200)
    }
  })

  it("holds for a move too", async () => {
    await give("Hannah", "Chloe")
    const answers = await Promise.all(["Paolo", "Andrea", "Bea"].map((one) => give(one, "Chloe", "Hannah")))
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409])
  })
})

describe("a reply that got lost", () => {
  it("is one connection, however often it's tapped again", async () => {
    for (let i = 0; i < 3; i++) expect((await give("Hannah", "Chloe")).status).toBe(200)
    for (let i = 0; i < 3; i++) expect((await give("Paolo", "Chloe", "Hannah")).status).toBe(200)
    // All of them on their way at once, as after a tunnel.
    expect((await Promise.all([1, 2, 3].map(() => give("Paolo", "Chloe", "Hannah")))).map(({ status }) => status)).toEqual([200, 200, 200])
    expect(await app.sql("select kind from disciples where disciple_id = $1", [await id("Chloe")])).toEqual([{ kind: "disciple" }])
    expect(await disciplerOf("Chloe")).toBe("Paolo")
    for (let i = 0; i < 2; i++) expect((await end("Paolo", "Chloe")).status).toBe(200)
    expect(await disciplerOf("Chloe")).toBeNull()
  })
})
