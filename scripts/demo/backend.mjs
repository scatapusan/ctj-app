/**
 * Boot the demo backend: a throwaway PostgreSQL with the real schema and every
 * migration applied, seeded with fictional people, behind the Supabase shim.
 *
 * Everything lives in a temporary folder and disappears when it stops.
 */
import EmbeddedPostgres from "embedded-postgres"
import pg from "pg"
import { readdirSync, readFileSync, rmSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import net from "node:net"
import os from "node:os"
import { startMailbox } from "./mail.mjs"
import { startShim } from "./postgrest-shim.mjs"
import { seed } from "./seed.mjs"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const MIGRATIONS = join(ROOT, "supabase", "migrations")

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })
}

/**
 * @param {object} [options]
 * @param {number} [options.port] port for the Supabase shim (0 = any free port).
 *   The mail server gets the one a thousand higher
 * @param {string[]} [options.skipMigrations] file name fragments to leave out,
 *   for checking that the app still works before a migration has been applied
 * @param {boolean} [options.mail] false for a server where nobody has set up email
 * @param {boolean} [options.quiet]
 */
export async function startBackend({ port = 0, skipMigrations = [], mail = true, quiet = true } = {}) {
  const pgPort = await freePort()
  // Named, not created: embedded-postgres makes the folder itself, and has to own
  // it because it runs the server as a separate user when started by root.
  const databaseDir = join(os.tmpdir(), `ctj-demo-${pgPort}-${Date.now()}`)
  const server = new EmbeddedPostgres({
    databaseDir,
    user: "postgres",
    password: "postgres",
    port: pgPort,
    persistent: false,
    onLog: () => {},
    onError: (error) => {
      if (!quiet) console.error(error)
    },
  })
  await server.initialise()
  await server.start()

  const connection = { host: "127.0.0.1", port: pgPort, user: "postgres", password: "postgres" }
  const bootstrap = new pg.Client({ ...connection, database: "postgres" })
  await bootstrap.connect()
  await bootstrap.query("create database ctj with encoding 'UTF8' template template0")
  await bootstrap.end()

  const pool = new pg.Pool({ ...connection, database: "ctj", max: 8 })
  pool.on("error", () => {})
  const client = await pool.connect()

  // Roles and grants as Supabase sets them up — including its default
  // privileges, which hand every NEW table to anon until RLS says otherwise.
  await client.query(`
    do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
    do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
    grant usage on schema public to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  `)
  await client.query(readFileSync(join(ROOT, "supabase", "schema-snapshot.sql"), "utf8"))

  const applied = []
  for (const file of readdirSync(MIGRATIONS).filter((name) => name.endsWith(".sql")).sort()) {
    if (skipMigrations.some((fragment) => file.includes(fragment))) continue
    await client.query(readFileSync(join(MIGRATIONS, file), "utf8"))
    applied.push(file)
  }

  const mailbox = mail ? await startMailbox(port && port + 1000) : null
  const shim = await startShim({ pool, port, quiet, mailbox })
  const summary = await seed(client, shim)
  client.release()

  return {
    url: shim.url,
    pool,
    shim,
    applied,
    summary,
    /** What the app needs to send here, instead of the settings for a real mail server. */
    mailSettings: {
      MAIL_URL: mailbox?.url ?? "",
      MAIL_FROM: mailbox ? "ctj.marikina@example.com" : "",
      GMAIL_ADDRESS: "",
      GMAIL_APP_PASSWORD: "",
    },
    /** Every email so far, oldest first. */
    letters: mailbox?.letters ?? [],
    async stop() {
      await mailbox?.close()
      await shim.close()
      await pool.end().catch(() => {})
      await server.stop().catch(() => {})
      rmSync(databaseDir, { recursive: true, force: true })
    },
  }
}
