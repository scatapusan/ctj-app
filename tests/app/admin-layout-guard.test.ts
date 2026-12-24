import { describe, it, expect, vi, beforeEach } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// The admin guard now lives in a Node-runtime server layout (not Edge
// middleware), so it can use the Node-crypto session verify safely. These tests
// cover the extracted guard helper + that the layout actually wires it.
vi.mock("next/navigation", () => ({
  redirect: vi.fn((url: string) => {
    throw new Error("NEXT_REDIRECT:" + url)
  }),
}))
const asked = vi.hoisted(() => ({ for: null as string | null }))
vi.mock("next/headers", () => ({ headers: async () => new Headers(asked.for ? { "x-asked-for": asked.for } : {}) }))
vi.mock("@/lib/admin-session", () => ({ readSession: vi.fn(), isPinFresh: () => true }))
const check = vi.hoisted(() => ({ confirmLeader: vi.fn() }))
vi.mock("@/lib/leader-check", () => check)

import { requireAdminPage } from "@/lib/admin-auth"
import { readSession } from "@/lib/admin-session"
import { redirect } from "next/navigation"

const mockedReadSession = vi.mocked(readSession)
const SESSION = { memberId: "x", email: "a@b.c", role: "core" as const, iat: 0 }

beforeEach(() => {
  vi.clearAllMocks()
  asked.for = null
  check.confirmLeader.mockImplementation(async (session: unknown) => ({ status: "ok", session }))
})

describe("requireAdminPage() — Node-runtime admin guard", () => {
  it("redirects to /admin/login when there is no session", async () => {
    mockedReadSession.mockResolvedValue(null)
    // redirect() throws by design
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT:/admin/login")
    expect(redirect).toHaveBeenCalledWith("/admin/login")
  })

  it("remembers the page that was asked for", async () => {
    mockedReadSession.mockResolvedValue(null)
    asked.for = "/admin/checkin?event=e1&close=1"
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT:/admin/login?next=%2Fadmin%2Fcheckin%3Fevent%3De1%26close%3D1")
  })

  it("returns the session (no redirect) when one exists", async () => {
    mockedReadSession.mockResolvedValue(SESSION)
    const s = await requireAdminPage()
    expect(redirect).not.toHaveBeenCalled()
    expect(s).toEqual(SESSION)
  })
})

describe("requireAdminPage() — someone who isn't a leader any more", () => {
  it("is sent back to sign in, with a reason", async () => {
    mockedReadSession.mockResolvedValue(SESSION)
    check.confirmLeader.mockResolvedValue({ status: "ended" })
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT:/admin/login?error=ended")
    asked.for = "/admin/members"
    await expect(requireAdminPage()).rejects.toThrow("NEXT_REDIRECT:/admin/login?error=ended&next=%2Fadmin%2Fmembers")
  })

  it("is not signed out just because the database is slow", async () => {
    mockedReadSession.mockResolvedValue(SESSION)
    check.confirmLeader.mockResolvedValue({ status: "unavailable" })
    await expect(requireAdminPage()).resolves.toEqual(SESSION)
  })
})

describe("the admin (dashboard) layout wires the guard", () => {
  it("calls requireAdminPage()", () => {
    const src = readFileSync(join(process.cwd(), "app/admin/(dashboard)/layout.tsx"), "utf8")
    expect(src).toMatch(/await requireAdminPage\s*\(/)
  })
})
