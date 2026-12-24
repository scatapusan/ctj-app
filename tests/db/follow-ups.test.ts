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

const MIGRATION = "20261225090100_follow_ups_and_event_details.sql"
const MEMBER = "00000000-0000-0000-0000-0000000000b1"
const LEADER = "00000000-0000-0000-0000-0000000000b2"

let db: TestDb

beforeAll(async () => {
  db = await startTestDb()
  await loadBaseSchema(db.client)
  await applyRolesAndGrants(db.client)
  await applyMigrations(db.client, allMigrations())
  await db.client.query(
    `insert into members (id, email, first_name, last_name) values
       ($1, 'member@x.test', 'A', 'Member'), ($2, 'leader@x.test', 'A', 'Leader')`,
    [MEMBER, LEADER],
  )
}, 90000)

afterAll(async () => {
  if (db) await stopTestDb(db)
})

const service = (sql: string, args: unknown[] = []) =>
  asRole(db.client, "service_role", async () => (await db.client.query(sql, args)).rows)

const log = (action: string) =>
  service(`insert into follow_ups (member_id, leader_id, leader_name, action) values ($1, $2, 'A Leader', $3) returning *`, [
    MEMBER,
    LEADER,
    action,
  ])

describe("follow-ups", () => {
  it("can only be read or written by the server", async () => {
    await log("messaged")
    for (const role of ["anon", "authenticated"]) {
      await expect(asRole(db.client, role, () => db.client.query("select * from follow_ups"))).rejects.toThrow(
        /permission denied/,
      )
      await expect(
        asRole(db.client, role, () =>
          db.client.query(`insert into follow_ups (member_id, leader_name, action) values ($1, 'x', 'messaged')`, [MEMBER]),
        ),
      ).rejects.toThrow(/permission denied/)
    }
  })

  it("accept only the taps the app offers, and have nowhere to write a story", async () => {
    await expect(log("gossip")).rejects.toThrow(/follow_ups_action_check/)
    const { rows } = await db.client.query(
      `select column_name from information_schema.columns where table_name = 'follow_ups' order by 1`,
    )
    expect(rows.map((r) => r.column_name)).toEqual(["action", "created_at", "id", "leader_id", "leader_name", "member_id"])
  })

  it("outlive the leader who made them, still saying who it was", async () => {
    await service("delete from members where id = $1", [LEADER])
    const rows = await service("select leader_id, leader_name from follow_ups where member_id = $1 limit 1", [MEMBER])
    expect(rows[0]).toEqual({ leader_id: null, leader_name: "A Leader" })
  })

  it("are erased with the person they are about", async () => {
    await service("delete from members where id = $1", [MEMBER])
    expect(await service("select * from follow_ups")).toEqual([])
  })
})

describe("the leader log", () => {
  it("is server-only and stores ids, never names of the people acted on", async () => {
    await expect(asRole(db.client, "anon", () => db.client.query("select * from leader_log"))).rejects.toThrow(
      /permission denied/,
    )
    const { rows } = await db.client.query(
      `select column_name from information_schema.columns where table_name = 'leader_log' order by 1`,
    )
    expect(rows.map((r) => r.column_name)).toEqual([
      "action", "created_at", "event_id", "id", "leader_id", "leader_name", "subject_id",
    ])
  })
})

describe("event details", () => {
  it("are optional, so existing events are untouched", async () => {
    const [event] = await service(`insert into events (name, event_date) values ('Fellowship', '2026-11-22') returning *`)
    expect(event).toMatchObject({ start_time: null, location: null, headcount: null, door_closed_at: null })
  })

  it("store a clock time, a short place and a sane headcount", async () => {
    const [event] = await service(
      `insert into events (name, event_date, start_time, location, headcount)
       values ('Fellowship', '2026-11-22', '15:00', 'CTJ Marikina', 34) returning *`,
    )
    expect(event).toMatchObject({ start_time: "15:00:00", location: "CTJ Marikina", headcount: 34 })
    await expect(
      service(`insert into events (name, event_date, location) values ('F', '2026-11-22', $1)`, ["x".repeat(161)]),
    ).rejects.toThrow(/events_location_check/)
    await expect(
      service(`insert into events (name, event_date, headcount) values ('F', '2026-11-22', -1)`),
    ).rejects.toThrow(/events_headcount_check/)
  })

  it("can be applied twice", async () => {
    await expect(applyMigrations(db.client, [MIGRATION])).resolves.toBeUndefined()
  })
})
