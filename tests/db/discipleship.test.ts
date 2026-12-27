import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"
import { Client } from "pg"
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

const MIGRATION = "20261226090000_discipleship_and_bible_study.sql"
const TABLES = ["studies", "disciples", "lifelines", "lifeline_people", "meetups", "meetup_people", "talks"]
const id = (n: number) => `00000000-0000-0000-0000-0000000000${n}`
const [HANNAH, KYLA, FAITH, PAOLO] = [id(11), id(12), id(13), id(14)]

let db: TestDb

beforeAll(async () => {
  db = await startTestDb()
  await loadBaseSchema(db.client)
  await applyRolesAndGrants(db.client)
  await applyMigrations(db.client, allMigrations())
  await db.client.query(
    `insert into members (id, email, first_name, last_name) values
       ($1, 'hannah@x.test', 'Hannah', 'P'), ($2, 'kyla@x.test', 'Kyla', 'E'), ($3, 'faith@x.test', 'Faith', 'M'), ($4, 'paolo@x.test', 'Paolo', 'M')`,
    [HANNAH, KYLA, FAITH, PAOLO],
  )
}, 90000)

afterAll(async () => {
  if (db) await stopTestDb(db)
})

const service = (sql: string, args: unknown[] = []) =>
  asRole(db.client, "service_role", async () => (await db.client.query(sql, args)).rows)
const links = () => service("select discipler_id, disciple_id, kind from disciples order by kind, discipler_id")

beforeEach(() => service("delete from disciples; delete from lifelines; delete from meetups; delete from studies"))

describe("discipleship and Bible study", () => {
  it("can only be read or written by the server", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const table of TABLES) {
        await expect(asRole(db.client, role, () => db.client.query(`select * from ${table}`)), table).rejects.toThrow(/permission denied/)
      }
      await expect(asRole(db.client, role, () => db.client.query("select set_discipler($1, $2)", [KYLA, HANNAH]))).rejects.toThrow(
        /permission denied/,
      )
      await expect(
        asRole(db.client, role, () => db.client.query("select save_meetup($1, '2026-12-20', array[$2]::uuid[])", [id(99), KYLA])),
      ).rejects.toThrow(/permission denied/)
    }
  })

  it("gives everyone one discipler at most, and moves them in one go", async () => {
    await service("insert into disciples (discipler_id, disciple_id, kind) values ($1, $2, 'prospect'), ($3, $2, 'prospect')", [HANNAH, KYLA, PAOLO])
    await service("select set_discipler($1, $2, $2)", [KYLA, HANNAH])
    // Hannah hoped to, and now does. Paolo still may hope.
    expect(await links()).toEqual([
      { discipler_id: HANNAH, disciple_id: KYLA, kind: "disciple" },
      { discipler_id: PAOLO, disciple_id: KYLA, kind: "prospect" },
    ])
    // That was a while ago. What happens to a hope when it's taken back at once: tests/integration/disciples.test.ts.
    await service("update disciples set created_at = now() - interval '1 day'")
    const give = async (discipler: string, before: string | null) =>
      (await service("select set_discipler($1, $2, null, $3) as now", [KYLA, discipler, before]))[0].now
    expect(await give(PAOLO, HANNAH)).toBe(PAOLO)
    // The reply got lost, so it's sent again.
    expect(await give(PAOLO, HANNAH)).toBe(PAOLO)
    expect(await links()).toEqual([{ discipler_id: PAOLO, disciple_id: KYLA, kind: "disciple" }])
    // Hannah's page still says that she disciples Kyla, and Faith's that nobody does.
    expect([await give(FAITH, HANNAH), await give(FAITH, null)]).toEqual([PAOLO, PAOLO])
    expect(await links()).toEqual([{ discipler_id: PAOLO, disciple_id: KYLA, kind: "disciple" }])
    await expect(service("insert into disciples (discipler_id, disciple_id) values ($1, $2)", [HANNAH, KYLA])).rejects.toThrow(/unique|duplicate/)
    await expect(give(KYLA, PAOLO)).rejects.toThrow(/disciples_not_oneself/)
    // Refused, so nothing about it happened.
    expect(await links()).toHaveLength(1)
  })

  it("lets only the first of two leaders have someone, when both tap in the same second", async () => {
    const other = new Client({ host: "127.0.0.1", port: db.port, user: "postgres", password: "postgres", database: "ctjtest" })
    await other.connect()
    try {
      const give = "select set_discipler($1, $2) as now"
      // Hannah's isn't quite done as Paolo's comes in, so he waits for hers.
      await db.client.query("begin")
      expect((await db.client.query(give, [KYLA, HANNAH])).rows[0].now).toBe(HANNAH)
      const paolos = other.query(give, [KYLA, PAOLO])
      expect(await Promise.race([paolos, new Promise((resolve) => setTimeout(resolve, 200, "waiting"))])).toBe("waiting")
      await db.client.query("commit")
      expect((await paolos).rows[0].now).toBe(HANNAH)
      expect(await links()).toEqual([{ discipler_id: HANNAH, disciple_id: KYLA, kind: "disciple" }])
    } finally {
      await other.end()
    }
  })

  it("keeps a meeting once, however often it's sent, and changes who was there", async () => {
    const save = (people: string[], passage: string) =>
      service("select save_meetup($1, '2026-12-20', $2::uuid[], $3, null, null, $4, $3)", [id(50), people, HANNAH, passage])
    await save([KYLA, FAITH], "John 15:1-8")
    await save([KYLA, FAITH], "John 15:1-8")
    await save([FAITH, PAOLO], "John 15:1-11")
    expect(await service("select led_by, passage from meetups")).toEqual([{ led_by: HANNAH, passage: "John 15:1-11" }])
    expect((await service("select member_id from meetup_people order by member_id")).map((row) => row.member_id)).toEqual([FAITH, PAOLO])
  })

  it("has nowhere to write about a person", async () => {
    const { rows } = await db.client.query(
      `select table_name, column_name from information_schema.columns
        where table_schema = 'public' and table_name = any($1) and data_type = 'text'`,
      [TABLES.filter((name) => name !== "studies")],
    )
    expect(rows.map((row) => `${row.table_name}.${row.column_name}`).sort()).toEqual([
      "disciples.kind",
      "lifeline_people.role",
      "lifelines.name",
      "lifelines.place",
      "meetups.passage",
      // One of three words.
      "talks.how",
    ])
  })

  it("lets someone be deleted, with everything that says they were in it", async () => {
    await service("insert into members (id, email, first_name, last_name) values ($1, 'gone@x.test', 'Gone', 'G')", [id(20)])
    await service("select set_discipler($1, $2)", [id(20), HANNAH])
    await service("insert into lifelines (id, name) values ($1, 'Concepcion')", [id(60)])
    await service("insert into lifeline_people values ($1, $2, 'leader')", [id(60), id(20)])
    await service("select save_meetup($1, '2026-12-20', $2::uuid[], $3, $4)", [id(51), [id(20), KYLA], id(20), id(60)])
    await service("delete from members where id = $1", [id(20)])
    expect(await links()).toEqual([])
    expect(await service("select * from lifeline_people")).toEqual([])
    // The others still met.
    expect(await service("select led_by from meetups")).toEqual([{ led_by: null }])
    expect((await service("select member_id from meetup_people")).map((row) => row.member_id)).toEqual([KYLA])
  })

  it("keeps the meetings and the event when a lesson is deleted", async () => {
    await service("insert into studies (id, slug, title, passage) values ($1, 'the-vine', 'The vine', 'John 15:1-8')", [id(70)])
    await service("insert into events (id, name, event_date, study_id, passage) values ($1, 'Fellowship', '2026-12-27', $2, 'John 15:1-8')", [id(80), id(70)])
    await service("select save_meetup($1, '2026-12-20', $2::uuid[], $3, null, $4, 'John 15:1-8')", [id(52), [KYLA], HANNAH, id(70)])
    await service("delete from studies where id = $1", [id(70)])
    expect(await service("select study_id, passage from events where id = $1", [id(80)])).toEqual([{ study_id: null, passage: "John 15:1-8" }])
    expect(await service("select study_id, passage from meetups")).toEqual([{ study_id: null, passage: "John 15:1-8" }])
    await service("delete from events where id = $1", [id(80)])
  })

  it("can be applied again without harm", async () => {
    await service("select set_discipler($1, $2)", [KYLA, HANNAH])
    await applyMigrations(db.client, [MIGRATION])
    expect(await links()).toHaveLength(1)
  })
})
