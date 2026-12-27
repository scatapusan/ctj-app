import { afterAll, beforeAll, vi } from "vitest"
import type pg from "pg"
import { DEMO_ANON_KEY, DEMO_SERVICE_KEY } from "../../scripts/demo/postgrest-shim.mjs"
import { startBackend } from "../../scripts/demo/backend.mjs"

/**
 * Real route handlers, real SQL, real migrations, real role grants. The only
 * things standing in are the HTTP front of Supabase (scripts/demo) and the
 * browser's cookie jar. Nothing here can reach production.
 */

interface Jar {
  get: (name: string) => { name: string; value: string } | undefined
  set: (name: string, value: string, options?: { maxAge?: number }) => void
  delete: (name: string) => void
}

const values = new Map<string, string>()
export const jar: Jar = {
  get: (name) => (values.has(name) ? { name, value: values.get(name)! } : undefined),
  set: (name, value, options) => {
    if (options?.maxAge === 0) values.delete(name)
    else values.set(name, value)
  },
  delete: (name) => values.delete(name),
}
export const cookieValue = (name: string) => values.get(name)
export const clearCookies = () => values.clear()

export interface TestApp {
  sql: <T extends pg.QueryResultRow = pg.QueryResultRow>(text: string, args?: unknown[]) => Promise<T[]>
  todayEventId: string
  hasPhoto: (name: string) => Promise<boolean>
  /** Every email the app has sent, oldest first. */
  letters: () => Backend["letters"]
}

type Backend = Awaited<ReturnType<typeof startBackend>>

/**
 * Boot one app per test file. `skip` leaves migrations out, to test the app
 * before they are applied. `mail` sets up email, which isn't there without it.
 */
export function startApp({ skip = [] as string[], mail = false } = {}): TestApp {
  let backend: Backend
  const app: TestApp = {
    sql: async (text, args) => (await backend.pool.query(text, args)).rows as never,
    todayEventId: "",
    hasPhoto: async (name) => {
      const response = await fetch(`${backend.url}/storage/v1/object/member-photos/${name}`, {
        headers: { authorization: `Bearer ${DEMO_SERVICE_KEY}` },
      })
      return response.ok
    },
    letters: () => backend.letters,
  }

  beforeAll(async () => {
    backend = await startBackend({ skipMigrations: skip, mail })
    app.todayEventId = backend.summary.todayEventId
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", backend.url)
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", DEMO_ANON_KEY)
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", DEMO_SERVICE_KEY)
    vi.stubEnv("ADMIN_SESSION_SECRET", "test-secret")
    vi.stubEnv("GOOGLE_SHEET_ID", "")
    for (const [name, value] of Object.entries(backend.mailSettings)) vi.stubEnv(name, value)
  }, 90000)

  afterAll(async () => {
    vi.unstubAllEnvs()
    await backend?.stop()
  })
  return app
}

/** The six digits in the last letter. */
export const codeInTheLast = (app: Pick<TestApp, "letters">) => app.letters().at(-1)!.text.match(/^\d{6}$/m)![0]

let address = 0
/** A request from a new address each time, unless one is given. */
export function request(method: string, body?: unknown, { url = "/", ip }: { url?: string; ip?: string } = {}) {
  address++
  return new Request(`http://localhost${url}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip ?? `10.${(address >> 16) & 255}.${(address >> 8) & 255}.${address & 255}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export const withId = (id: string) => ({ params: Promise.resolve({ id }) })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function reply(response: Response): Promise<{ status: number; body: any }> {
  return { status: response.status, body: await response.json().catch(() => null) }
}
