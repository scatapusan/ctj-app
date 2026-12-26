/**
 * npm run demo — the whole app on this computer, with fictional people.
 *
 *   npm run demo                      app on http://localhost:3000
 *   npm run demo -- --port 4000       a different port
 *   npm run demo -- --prod            serve the production build (run `npm run build` first)
 *   npm run demo -- --backend         only the fake Supabase, on port 54321
 *   npm run demo -- --skip 20261225   leave out migrations whose file name matches
 *   npm run demo -- --no-mail         as on a server where email isn't set up
 *
 * It never talks to the real Supabase project, to Google Sheets or to Gmail:
 * every setting that would point there is overridden below, even if .env.local
 * has it.
 */
import { spawn } from "node:child_process"
import { startBackend } from "./backend.mjs"
import { DEMO_ANON_KEY, DEMO_SERVICE_KEY } from "./postgrest-shim.mjs"

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const option = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at === -1 ? fallback : args[at + 1]
}

const port = Number(option("port", 3000))
const backend = await startBackend({
  port: Number(option("backend-port", 54321)),
  skipMigrations: option("skip", "").split(",").filter(Boolean),
  mail: !flag("no-mail"),
  quiet: !flag("verbose"),
})

console.log(`
  Demo database ready: ${backend.summary.members} fictional people, ${backend.summary.events} events
  Fake Supabase:       ${backend.url}

  Leader sign-in       http://localhost:${port}/admin/login
    Admin              admin@example.com   PIN 2468
    Core leader        core@example.com    PIN 1357
    Codes by email     ${flag("no-mail") ? "off" : `arrive at ${backend.url}/mail`}
  Member check-in      http://localhost:${port}
    Try                hannah.pascual@example.com
`)

let app = null
if (!flag("backend")) {
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", flag("prod") ? "start" : "dev", "-p", String(port)], {
    stdio: "inherit",
    env: {
      ...process.env,
      NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SUPABASE_URL: backend.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: DEMO_ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: DEMO_SERVICE_KEY,
      ADMIN_SESSION_SECRET: "demo-only-session-secret",
      GOOGLE_SHEET_ID: "",
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "",
      GOOGLE_PRIVATE_KEY: "",
      GOOGLE_SHEET_OWNER_EMAIL: "",
      ...backend.mailSettings,
    },
  })
  app.on("exit", (code) => shutdown(code ?? 0))
}

let stopping = false
async function shutdown(code = 0) {
  if (stopping) return
  stopping = true
  app?.kill()
  await backend.stop()
  process.exit(code)
}
process.on("SIGINT", () => shutdown())
process.on("SIGTERM", () => shutdown())
