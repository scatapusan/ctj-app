import EmbeddedPostgres from "embedded-postgres"
import { Client } from "pg"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import os from "node:os"
import net from "node:net"

/** Ask the OS for a free TCP port (avoids Windows' excluded port ranges). */
function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.listen(0, "127.0.0.1", () => {
      const address = srv.address()
      if (address && typeof address === "object") {
        const port = address.port
        srv.close(() => resolve(port))
      } else {
        srv.close(() => reject(new Error("no port assigned")))
      }
    })
    srv.on("error", reject)
  })
}

const ROOT = process.cwd()

export interface TestDb {
  pg: EmbeddedPostgres
  client: Client
  port: number
}

/**
 * Boot a throwaway embedded PostgreSQL (no Docker) for DB-level tests.
 * Each call uses a unique port + data dir so files can run in parallel.
 * NOTE: local PG version may differ from prod (Supabase PG17); RLS / policy /
 * grant semantics are identical across these versions.
 */
export async function startTestDb(): Promise<TestDb> {
  // OS-assigned free ports (guessed ports collide with each other and with
  // Windows' excluded port ranges); still retried because a freed port can be
  // re-taken in the window before postgres binds it.
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    const port = await getFreePort()
    const databaseDir = join(os.tmpdir(), `ctj-pgtest-${port}-${Date.now()}`)
    const pg = new EmbeddedPostgres({ databaseDir, user: "postgres", password: "postgres", port, persistent: false })
    try {
      await pg.initialise()
      await pg.start()
      // Force UTF8 (from template0). The Windows default cluster encoding is
      // WIN1252, which rejects characters like U+2192 that appear naturally in
      // migration comments — a failure mode that has nothing to do with the
      // SQL being tested.
      const bootstrap = new Client({ host: "127.0.0.1", port, user: "postgres", password: "postgres", database: "postgres" })
      await bootstrap.connect()
      await bootstrap.query(`create database ctjtest with encoding 'UTF8' template template0`)
      await bootstrap.end()
      const client = new Client({ host: "127.0.0.1", port, user: "postgres", password: "postgres", database: "ctjtest" })
      await client.connect()
      return { pg, client, port }
    } catch (err) {
      lastError = err
      try { await pg.stop() } catch { /* ignore */ }
    }
  }
  throw lastError
}

export async function stopTestDb(db: TestDb): Promise<void> {
  try { await db.client.end() } catch { /* ignore */ }
  try { await db.pg.stop() } catch { /* ignore */ }
}

/** Load the production schema snapshot (tables, constraints, functions, RLS policies). */
export async function loadBaseSchema(client: Client): Promise<void> {
  const sql = readFileSync(join(ROOT, "supabase", "schema-snapshot.sql"), "utf8")
  await client.query(sql)
}

/** Create the Supabase roles + prod-matching grants so anon/service_role behave like production. */
export async function applyRolesAndGrants(client: Client): Promise<void> {
  await client.query(`
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
  `)
  await client.query(`grant usage on schema public to anon, authenticated, service_role;`)
  await client.query(`grant select, insert, update on public.members to anon, authenticated;`)
  await client.query(`grant select, insert on public.attendance to anon, authenticated;`)
  await client.query(`grant select on public.events to anon, authenticated;`)
  await client.query(`grant all on all tables in schema public to service_role;`)
  await client.query(`grant execute on function public.verify_pin(uuid, text) to anon, authenticated, service_role;`)
  // Supabase hands every NEW table and function to anon and authenticated BY
  // NAME. A migration that only revokes from PUBLIC leaves those grants in
  // place, so without this the "anon is denied" tests pass here and are wrong
  // in production — which is exactly what happened with register_and_checkin.
  await client.query(`
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `)
}

/** Every migration in the repo, in the order they are applied. */
export function allMigrations(): string[] {
  return readdirSync(join(ROOT, "supabase", "migrations"))
    .filter((name) => name.endsWith(".sql"))
    .sort()
}

/** Apply repo migrations (in the given order) to the test DB. */
export async function applyMigrations(client: Client, files: string[]): Promise<void> {
  for (const f of files) {
    const sql = readFileSync(join(ROOT, "supabase", "migrations", f), "utf8")
    await client.query(sql)
  }
}

/** Run a callback with the connection switched to a given role (anon/service_role), then reset. */
export async function asRole<T>(client: Client, role: string, fn: () => Promise<T>): Promise<T> {
  await client.query(`set role ${role}`)
  try {
    return await fn()
  } finally {
    await client.query("reset role")
  }
}
