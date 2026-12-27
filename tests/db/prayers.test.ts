import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { allMigrations, applyMigrations, applyRolesAndGrants, asRole, loadBaseSchema, startTestDb, stopTestDb, type TestDb } from "./harness"

const MIGRATION = "20261226090000_discipleship_and_bible_study.sql"

let db: TestDb
beforeAll(async () => {
  db = await startTestDb()
  await loadBaseSchema(db.client)
  await applyRolesAndGrants(db.client)
  await applyMigrations(db.client, allMigrations())
}, 90000)
afterAll(async () => {
  if (db) await stopTestDb(db)
})

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const service = (sql: string, args: unknown[] = []) =>
  asRole(db.client, "service_role", async () => (await db.client.query(sql, args)).rows)

const write = (n: number, place = "wall") =>
  service("insert into prayers (id, words, place, key_hash, written_on, last_day) values ($1, 'For my exams', $2, 'x', '2026-12-26', '2027-01-25')", [id(n), place])

beforeEach(() => service("delete from prayers"))

describe("prayers", () => {
  it("can only be read or written by the server", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const table of ["prayers", "prayer_updates"]) {
        await expect(asRole(db.client, role, () => db.client.query(`select * from ${table}`)), table).rejects.toThrow(/permission denied/)
      }
      await expect(asRole(db.client, role, () => db.client.query("select praying($1)", [{ do: "read", today: "2026-12-26" }]))).rejects.toThrow(/permission denied/)
    }
  })

  it("have nowhere to keep who wrote one, or at what time", async () => {
    const { rows } = await db.client.query(
      `select table_name, column_name, data_type from information_schema.columns
        where table_schema = 'public' and table_name in ('prayers', 'prayer_updates') order by table_name, column_name`,
    )
    // If this fails because you added a column: could it ever tell a leader, or us, who wrote a prayer?
    // People were promised that nobody can find out. `read_by` is the leader who read it.
    expect(rows.map((row) => `${row.table_name}.${row.column_name}`)).toEqual([
      "prayer_updates.answered",
      "prayer_updates.id",
      // Which of one prayer's own updates came first. It says nothing about when.
      "prayer_updates.nth",
      "prayer_updates.place",
      "prayer_updates.prayer_id",
      "prayer_updates.read_by",
      "prayer_updates.words",
      "prayer_updates.written_on",
      "prayers.audience",
      "prayers.from_leaders",
      "prayers.id",
      "prayers.key_hash",
      "prayers.kind",
      "prayers.last_day",
      "prayers.place",
      "prayers.prayed",
      "prayers.read_by",
      "prayers.reason",
      "prayers.words",
      "prayers.written_on",
    ])
    expect(rows.filter((row) => /time/.test(row.data_type))).toEqual([])
  })

  it("count everyone who prayed, only on the wall, and never below nobody", async () => {
    await write(1)
    await write(2, "leaders")
    const prayed = async (n: number) => (await service("select prayed from prayers where id = $1", [id(n)]))[0].prayed
    const says = (what: string, n: number) => service("select praying($1)", [{ do: what, id: id(n), today: "2026-12-26" }])
    await Promise.all(Array.from({ length: 5 }, () => says("prayed", 1)))
    await says("not after all", 1)
    await says("prayed", 2)
    expect(await prayed(1)).toBe(4)
    expect(await prayed(2)).toBe(0)
    await write(3)
    await says("not after all", 3)
    expect(await prayed(3)).toBe(0)
  })

  // The database's log has the time of every request, and may have the size of the answer. All of the prayers are in it.
  it("doesn't show in the size of the answer that somebody has just written one", async () => {
    const today = "2026-12-26"
    const size = async (p: object) => JSON.stringify((await service("select praying($1)", [p]))[0].praying).length
    const before = await Promise.all(Array.from({ length: 8 }, () => size({ do: "read", today })))
    const words = "a".repeat(300)
    const wrote = await size({ do: "write", kind: "ask", audience: "everyone", words, id: id(900), key_hash: "k", today, last_day: "2027-01-25", most: 200 })
    for (const one of [...before, wrote]) {
      expect(one).toBeGreaterThan(16384 - 100)
      expect(one).toBeLessThan(2 * 16384 + 4096 + 100)
    }
    // Two answers about the same prayers aren't the same size either.
    expect(new Set(before).size).toBeGreaterThan(4)
    await service("delete from prayers where id = $1", [id(900)])
  })

  it("don't get in each other's way when a whole room writes, prays and looks at once", async () => {
    const { Pool } = await import("pg")
    const pool = new Pool({ host: "127.0.0.1", port: db.port, user: "postgres", password: "postgres", database: "ctjtest", max: 12 })
    const today = "2026-12-26"
    try {
      const one = (n: number) => ({ id: id(n), key_hash: `key ${n}`, last_day: "2027-01-25", most: 500, today })
      const all = Array.from({ length: 40 }, (_, n) => [
        pool.query("select praying($1)", [{ do: "write", kind: "ask", audience: "everyone", words: `Number ${n}`, ...one(100 + n) }]),
        pool.query("select praying($1)", [{ do: "read", today }]),
        pool.query("select praying($1)", [{ do: "prayed", id: id(100), today }]),
      ]).flat()
      const answers = await Promise.all(all)
      expect(answers.every(({ rows }) => rows[0].praying.said === "ok")).toBe(true)
      expect(await service("select id from prayers")).toHaveLength(40)
    } finally {
      await pool.end()
    }
  })

  it("can be deleted twelve at a time while others are praying", async () => {
    const { Pool } = await import("pg")
    const pool = new Pool({ host: "127.0.0.1", port: db.port, user: "postgres", password: "postgres", database: "ctjtest", max: 12 })
    const today = "2026-12-26"
    try {
      await service("insert into prayers (id, words, key_hash, written_on, last_day) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'junk', 'x', $1, '2027-01-25' from generate_series(1, 240) n", [today])
      const looking = Array.from({ length: 80 }, () => pool.query("select praying($1)", [{ do: "prayed", id: id(239), today }]))
      const deleting = Array.from({ length: 19 }, (_, n) =>
        pool.query("select delete_prayers($1, '{}', 'waiting') as answer", [Array.from({ length: 12 }, (_, i) => id(12 * n + i + 1))]),
      )
      expect((await Promise.all(deleting)).map(({ rows }) => rows[0].answer)).toEqual(Array(19).fill({ deleted: 12, left: 0 }))
      await Promise.all(looking)
      expect(await service("select id from prayers")).toHaveLength(12)
    } finally {
      await pool.end()
    }
  })

  it("take their updates with them, and outlive the leader who read them", async () => {
    await service("insert into members (id, email, first_name, last_name) values ($1, 'leader@x.test', 'Lea', 'Der')", [id(20)])
    await write(1)
    await service("update prayers set read_by = $1", [id(20)])
    await service("insert into prayer_updates (prayer_id, words, answered, written_on) values ($1, 'I passed!', true, '2026-12-28')", [id(1)])
    await service("delete from members where id = $1", [id(20)])
    expect(await service("select words, read_by from prayers")).toEqual([{ words: "For my exams", read_by: null }])
    await service("delete from prayers where id = $1", [id(1)])
    expect(await service("select * from prayer_updates")).toEqual([])
  })

  it("stay when the update is applied again", async () => {
    await write(1)
    await applyMigrations(db.client, [MIGRATION])
    expect(await service("select id from prayers")).toEqual([{ id: id(1) }])
  })

  it("have as much room after an earlier version of the update, and talks that were in it twice are one", async () => {
    await db.client.query("alter table prayers drop constraint prayers_words_check, add constraint prayers_words_check check (char_length(words) between 1 and 600)")
    await db.client.query("drop index talks_once_idx")
    await service("insert into members (id, email, first_name, last_name) values ($1, 'lea@x.test', 'Lea', 'Der'), ($2, 'dis@x.test', 'Dis', 'Ciple')", [id(30), id(31)])
    for (const how of ["talked", "talked", "called"]) await service("insert into talks (member_id, leader_id, talked_on, how) values ($1, $2, '2026-12-20', $3)", [id(31), id(30), how])
    await applyMigrations(db.client, [MIGRATION])
    expect(await service("select how from talks order by how")).toEqual([{ how: "called" }, { how: "talked" }])
    await service("insert into prayers (words, key_hash, written_on, last_day) values ($1, 'x', '2026-12-26', '2027-01-25')", ["a".repeat(2000)])
    await service("delete from members where id in ($1, $2)", [id(30), id(31)])
  })
})
