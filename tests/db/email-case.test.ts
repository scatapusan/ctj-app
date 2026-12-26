import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { allMigrations, applyMigrations, applyRolesAndGrants, loadBaseSchema, startTestDb, stopTestDb, type TestDb } from "./harness"

const MIGRATION = "20261225090000_pin_and_access_security.sql"

let db: TestDb
type Row = { first_name: string; email: string; untouched: boolean }
const people = async () =>
  (await db.client.query<Row>("select first_name, email, created_at = updated_at as untouched from members order by first_name")).rows
const emails = async () => Object.fromEntries((await people()).map((row) => [row.first_name, row.email]))

/** The import kept emails as people had typed them. The app only ever looks for them in lower case. */
describe("emails saved with capitals", () => {
  beforeAll(async () => {
    db = await startTestDb()
    await loadBaseSchema(db.client)
    await applyRolesAndGrants(db.client)
    await applyMigrations(db.client, allMigrations().filter((name) => name < MIGRATION))
    await db.client.query(
      `insert into members (email, first_name, last_name, created_at, updated_at)
       select email, first_name, 'Cruz', '2026-04-01', '2026-04-01' from (values
         ('Juan.Cruz@Example.com', 'Juan'),
         (' spaced@example.com ', 'Spaced'),
         ('plain@example.com', 'Plain'),
         ('Twice@example.com', 'Twice-old'),
         ('twice@example.com', 'Twice-new'),
         ('BOTH@example.com', 'Both-one'),
         ('Both@example.com', 'Both-two')
       ) as rows (email, first_name)`,
    )
    await applyMigrations(db.client, [MIGRATION])
  }, 90000)
  afterAll(async () => {
    if (db) await stopTestDb(db)
  })

  it("are put in lower case, so their owner is found", async () => {
    expect(await emails()).toMatchObject({ Juan: "juan.cruz@example.com", Spaced: "spaced@example.com", Plain: "plain@example.com" })
  })

  it("are left alone when that would make two records one email", async () => {
    expect(await emails()).toMatchObject({
      "Twice-old": "Twice@example.com",
      "Twice-new": "twice@example.com",
      "Both-one": "BOTH@example.com",
      "Both-two": "Both@example.com",
    })
  })

  it("don't make anyone look edited, which is how the birthday repair tells who is left", async () => {
    expect((await people()).every((row) => row.untouched)).toBe(true)
  })

  it("can be put right again after someone has sorted out the double, and running it twice does no harm", async () => {
    await db.client.query("delete from members where first_name = 'Twice-new'")
    await applyMigrations(db.client, [MIGRATION])
    await applyMigrations(db.client, [MIGRATION])
    expect(await emails()).toMatchObject({ "Twice-old": "twice@example.com", Juan: "juan.cruz@example.com", "Both-one": "BOTH@example.com" })
  })
})
