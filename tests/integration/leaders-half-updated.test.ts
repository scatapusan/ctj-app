import { describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, reply, request, startApp } from "./app"
import type { HomeResponse } from "@/lib/api-types"
import { POST as login } from "@/app/api/admin/login/route"
import { GET as home } from "@/app/api/admin/home/route"

/**
 * The two database updates are pasted in by hand, one after the other. Whoever
 * forgets one has to hear about that one: with only the second, everything new
 * switches on while PINs can still be read.
 */
describe.each([
  { run: "only the follow-ups one", skip: ["20261225090000"], said: ["security"] },
  { run: "only the security one", skip: ["20261225090100"], said: ["migration"] },
  { run: "neither", skip: ["20261225"], said: ["security", "migration"] },
  { run: "both", skip: [], said: [] },
])("Home, when $run has run", ({ skip, said }) => {
  startApp({ skip })

  it("says what's missing, the most serious first, and where the steps are", async () => {
    clearCookies()
    await login(request("POST", { email: "admin@example.com", pin: "2468" }))
    const { checks } = (await reply(await home())).body as HomeResponse
    const updates = checks.filter((check) => check.id === "security" || check.id === "migration")
    expect(updates.map((check) => check.id)).toEqual(said)
    expect(checks.slice(0, said.length)).toEqual(updates)
    for (const { id, text } of updates) {
      expect(text).toContain("docs/update-december-2026.md")
      if (id === "security") expect(text).toMatch(/^The security update hasn't run yet\. PINs can be read, and strangers can add people\./)
    }
  })
})
