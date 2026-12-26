import { Client } from "pg"
import { describe, it, expect, beforeAll, afterAll } from "vitest"
import {
  allMigrations,
  applyMigrations,
  applyRolesAndGrants,
  asRole,
  loadBaseSchema,
  startTestDb,
  stopTestDb,
  type TestDb,
} from "./harness"

const MIGRATION = "20261225090000_pin_and_access_security.sql"
const EVENT = "00000000-0000-0000-0000-0000000000e1"
const CHOSEN = "00000000-0000-0000-0000-0000000000a1"
const STARTER = "00000000-0000-0000-0000-0000000000a2"
const LONG = "00000000-0000-0000-0000-0000000000a3"

let db: TestDb

beforeAll(async () => {
  db = await startTestDb()
  await loadBaseSchema(db.client)
  await applyRolesAndGrants(db.client)
  await applyMigrations(db.client, allMigrations().filter((name) => name < MIGRATION))
  await db.client.query(`insert into events (id, name, event_date) values ($1, 'Fellowship', '2026-11-22')`, [EVENT])
  // People as they are stored today: PINs in plain text.
  await db.client.query(
    `insert into members (id, email, first_name, last_name, pin) values
       ($1, 'chosen@x.test', 'Chosen', 'Pin', '4321'),
       ($2, 'starter@x.test', 'Starter', 'Pin', '1234'),
       ($3, 'leader@x.test', 'Leader', 'Pin', '482913')`,
    [CHOSEN, STARTER, LONG],
  )
}, 90000)

afterAll(async () => {
  if (db) await stopTestDb(db)
})

const service = <T>(sql: string, args: unknown[] = []) =>
  asRole(db.client, "service_role", async () => (await db.client.query(sql, args)).rows as T[])

const verify = async (id: string, pin: string | null) =>
  (await service<{ ok: boolean }>("select verify_pin($1::uuid, $2::text) as ok", [id, pin]))[0].ok

const storedPin = async (id: string) =>
  (await db.client.query("select pin from members where id = $1", [id])).rows[0].pin as string

describe("before the migration (what production looks like today)", () => {
  it("lets anyone with the public key create members and mark attendance", async () => {
    const res = await asRole(db.client, "anon", () =>
      db.client.query(
        `select first_name, pin from register_and_checkin(
           '{"email":"stranger@x.test","first_name":"Made","last_name":"Up"}'::jsonb, $1::uuid, 'attended', null)`,
        [EVENT],
      ),
    )
    expect(res.rows[0]).toEqual({ first_name: "Made", pin: "1234" })
  })

  it("opens a profile with the shared starter PIN", async () => {
    expect(await verify(STARTER, "1234")).toBe(true)
  })
})

describe("after the migration", () => {
  beforeAll(async () => {
    await applyMigrations(db.client, [MIGRATION])
  }, 60000)

  it("refuses anon every function that touches members", async () => {
    const { rows } = await db.client.query(
      `select p.proname, has_function_privilege('anon', p.oid, 'execute') as anon,
              has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
              has_function_privilege('service_role', p.oid, 'execute') as service
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public'
          and p.proname in ('register_and_checkin', 'verify_pin', 'change_pin', 'throttle_hit', 'throttle_clear')
        order by 1`,
    )
    expect(rows).toHaveLength(5)
    for (const row of rows) {
      expect(row, row.proname).toMatchObject({ anon: false, authenticated: false, service: true })
    }
    await expect(
      asRole(db.client, "anon", () =>
        db.client.query(
          `select register_and_checkin('{"email":"again@x.test","first_name":"A","last_name":"B"}'::jsonb, $1::uuid)`,
          [EVENT],
        ),
      ),
    ).rejects.toThrow(/permission denied/)
  })

  it("changes a PIN only while the old one is still the right one, even at the very same moment", async () => {
    const change = async (from: string, to: string) => (await service<{ stored: string | null }>("select change_pin($1::uuid, $2::text, $3::text) as stored", [CHOSEN, from, to]))[0].stored
    const before = await storedPin(CHOSEN)
    expect(await change("0000", "8642")).toBeNull()
    expect(await storedPin(CHOSEN)).toBe(before)
    await service("update members set pin = '7351' where id = $1", [CHOSEN])
    expect(await change("7351", "8642")).toBe(await storedPin(CHOSEN))
    expect(await verify(CHOSEN, "8642")).toBe(true)

    // An admin makes them a leader, and that takes the PIN away. Whoever else knew it is changing it just then.
    const admin = new Client({ host: "127.0.0.1", port: db.port, user: "postgres", password: "postgres", database: "ctjtest" })
    await admin.connect()
    await admin.query("begin")
    await admin.query("update members set pin = '1234', is_youth_ya_core = true where id = $1", [CHOSEN])
    const late = change("8642", "9753")
    await new Promise((resolve) => setTimeout(resolve, 150))
    await admin.query("commit")
    expect(await late).toBeNull()
    expect(await storedPin(CHOSEN)).toBe("1234")
    await admin.end()
    // "Not chosen yet" isn't one that can be changed.
    expect(await change("1234", "9753")).toBeNull()
    await db.client.query("update members set pin = $2, is_youth_ya_core = false where id = $1", [CHOSEN, before])
  })

  it("no longer stores any chosen PIN as typed", async () => {
    expect(await storedPin(CHOSEN)).toMatch(/^\$2[abxy]\$/)
    expect(await storedPin(LONG)).toMatch(/^\$2[abxy]\$/)
    const { rows } = await db.client.query(
      `select count(*)::int as n from members where pin <> '1234' and pin !~ '^\\$2'`,
    )
    expect(rows[0].n).toBe(0)
  })

  it("still accepts everyone's existing PIN", async () => {
    expect(await verify(CHOSEN, "4321")).toBe(true)
    expect(await verify(LONG, "482913")).toBe(true)
    expect(await verify(CHOSEN, "4322")).toBe(false)
    expect(await verify(CHOSEN, "")).toBe(false)
    expect(await verify(CHOSEN, null)).toBe(false)
  })

  it("does not accept the stored hash itself as a PIN", async () => {
    expect(await verify(CHOSEN, await storedPin(CHOSEN))).toBe(false)
  })

  it("never opens a profile with the starter PIN", async () => {
    expect(await storedPin(STARTER)).toBe("1234")
    expect(await verify(STARTER, "1234")).toBe(false)
  })

  it("hashes PINs written by code that sends them plain", async () => {
    await service("update members set pin = '9753' where id = $1", [STARTER])
    expect(await storedPin(STARTER)).toMatch(/^\$2/)
    expect(await verify(STARTER, "9753")).toBe(true)
    expect(await verify(STARTER, "1234")).toBe(false)
  })

  it("hashes a PIN chosen during registration, and marks a skipped one as unset", async () => {
    const register = (email: string, pin?: string) =>
      service<{ id: string }>("select id from register_and_checkin($1::jsonb, $2::uuid)", [
        JSON.stringify({ email, first_name: "New", last_name: "Face", ...(pin ? { pin } : {}) }),
        EVENT,
      ])
    const [chose] = await register("chose@x.test", "2580")
    expect(await storedPin(chose.id)).toMatch(/^\$2/)
    expect(await verify(chose.id, "2580")).toBe(true)

    const [skipped] = await register("skipped@x.test")
    expect(await storedPin(skipped.id)).toBe("1234")
    expect(await verify(skipped.id, "1234")).toBe(false)
  })

  it("leaves the stored PIN alone when something else about the member changes", async () => {
    const before = await storedPin(CHOSEN)
    await service("update members set nickname = 'Cho' where id = $1", [CHOSEN])
    expect(await storedPin(CHOSEN)).toBe(before)
  })

  it("can be run twice without locking anyone out", async () => {
    await applyMigrations(db.client, [MIGRATION])
    expect(await verify(CHOSEN, "4321")).toBe(true)
  })
})

describe("the shared attempt counter", () => {
  const hit = async (key: string, limit = 3, seconds = 60) =>
    (await service<{ allowed: boolean; retry_after: number }>("select * from throttle_hit($1, $2, $3)", [key, limit, seconds]))[0]

  it("blocks after the limit and says how long to wait", async () => {
    expect((await hit("k1")).allowed).toBe(true)
    expect((await hit("k1")).allowed).toBe(true)
    expect((await hit("k1")).allowed).toBe(true)
    const blocked = await hit("k1")
    expect(blocked.allowed).toBe(false)
    expect(blocked.retry_after).toBeGreaterThan(0)
    expect(blocked.retry_after).toBeLessThanOrEqual(60)
  })

  it("counts each key on its own", async () => {
    expect((await hit("someone-else")).allowed).toBe(true)
  })

  it("starts over when the window ends", async () => {
    await db.client.query("update auth_throttle set window_ends_at = now() - interval '1 second' where key = 'k1'")
    expect((await hit("k1")).allowed).toBe(true)
  })

  it("forgets a key after a successful sign-in", async () => {
    for (let i = 0; i < 4; i++) await hit("k2")
    await service("select throttle_clear('k2')")
    expect((await hit("k2")).allowed).toBe(true)
  })

  it("can look without counting, for limits that only count failures", async () => {
    const peek = async () =>
      (await service<{ allowed: boolean }>("select * from throttle_hit('misses', 2, 60, 0)"))[0].allowed
    expect(await peek()).toBe(true)
    expect(await peek()).toBe(true)
    await hit("misses", 2)
    await hit("misses", 2)
    expect(await peek()).toBe(false)
  })

  it("is invisible to the public key", async () => {
    await expect(asRole(db.client, "anon", () => db.client.query("select * from auth_throttle"))).rejects.toThrow(
      /permission denied/,
    )
  })
})
