import { describe, it, expect, vi, beforeEach } from "vitest"

/**
 * The routes that write to the ministry's Google Sheet are for admins only.
 * Everything outside the route (database, Google) is mocked.
 */

// Controls "who is logged in".
vi.mock("@/lib/admin-session", () => ({ readSession: vi.fn(), isPinFresh: () => true }))
vi.mock("@/lib/leader-check", () => ({
  confirmLeader: async (session: unknown) => ({ status: "ok", session }),
}))
vi.mock("@/lib/leader-log", () => ({ logAction: vi.fn(async () => {}) }))

// Fake Supabase service-role client — never hits a real DB.
vi.mock("@/lib/supabase-server", () => {
  function makeQb() {
    const qb: Record<string, unknown> = {}
    const chain = () => qb
    Object.assign(qb, {
      select: chain,
      order: chain,
      eq: chain,
      in: chain,
      gte: chain,
      limit: chain,
      range: chain,
      returns: chain,
      single: async () => ({
        data: { id: "x", first_name: "A", last_name: "B", email: "a@b.c", name: "Event" },
        error: null,
      }),
      // Thenable: awaiting the builder resolves to an empty result set.
      then: (resolve: (v: unknown) => void) => resolve({ data: [], error: null }),
    })
    return qb
  }
  return {
    createRouteHandlerClient: vi.fn(() => ({ from: () => makeQb() })),
  }
})

// Fake Google Sheets helper lib.
vi.mock("@/lib/google-sheets", () => ({
  isSheetsConfigured: () => true,
  MEMBERS_HEADERS: [],
  ATTENDANCE_HEADERS: [],
  exportAllToSheet: vi.fn(async () => ({ members: 0, attendance: 0 })),
  syncMemberToSheet: vi.fn(async () => {}),
  syncAttendanceToSheet: vi.fn(async () => {}),
}))

// Making a new sheet goes to Google directly.
vi.mock("@/lib/google-api", () => ({
  createSpreadsheet: vi.fn(async () => "sheet_123"),
  shareWith: vi.fn(async () => {}),
  spreadsheet: () => ({ write: vi.fn(async () => {}) }),
}))

import { readSession } from "@/lib/admin-session"
import { POST as exportPOST } from "@/app/api/sheets/export/route"
import { POST as initPOST } from "@/app/api/sheets/init/route"

const mockedReadSession = vi.mocked(readSession)
const ADMIN_SESSION = { memberId: "m1", email: "admin@ctj.test", role: "admin" as const, iat: 0 }

beforeEach(() => {
  vi.clearAllMocks()
})

describe("/api/sheets/export auth gate", () => {
  it("rejects an anonymous (no session) POST with 403", async () => {
    mockedReadSession.mockResolvedValue(null)
    const res = await exportPOST()
    expect(res.status).toBe(403)
  })

  it("rejects a core leader", async () => {
    mockedReadSession.mockResolvedValue({ ...ADMIN_SESSION, role: "core" })
    expect((await exportPOST()).status).toBe(403)
  })

  it("allows an authenticated admin POST", async () => {
    mockedReadSession.mockResolvedValue(ADMIN_SESSION)
    const res = await exportPOST()
    expect(res.status).toBe(200)
  })
})

describe("/api/sheets/init auth gate", () => {
  it("rejects an anonymous (no session) POST with 403", async () => {
    mockedReadSession.mockResolvedValue(null)
    const res = await initPOST()
    expect(res.status).toBe(403)
  })

  it("allows an authenticated admin POST", async () => {
    mockedReadSession.mockResolvedValue(ADMIN_SESSION)
    const res = await initPOST()
    expect(res.status).toBe(200)
  })
})
