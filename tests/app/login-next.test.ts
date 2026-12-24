import { describe, expect, it } from "vitest"
import { nextPath } from "@/components/admin/login/next-path"

/** A sign-in link must never be able to send a leader anywhere but the console. */
describe("where sign-in goes next", () => {
  it.each(["/admin", "/admin/members", "/admin/checkin?event=1&close=1", "/admin/events/abc/poster"])("goes to %s", (path) => {
    expect(nextPath(path)).toBe(path)
  })

  it.each([
    "//evil.example",
    "/\\evil",
    "/admin\\..\\..\\evil",
    "https://evil.example/admin",
    "https:/admin",
    "javascript:alert(1)",
    "/administrator",
    "/admin.evil.example",
    "/admin/login",
    "/admin/login?next=/admin/login",
    "/admin/./login",
    "/admin/../",
    "/admin/../attend",
    "/admin/%2e%2e/attend",
    "/admin/..//evil.example",
    "/attend",
    "",
    undefined,
    ["/admin/members", "/admin/events"],
  ])("falls back to home for %s", (path) => {
    expect(nextPath(path)).toBe("/admin")
  })
})
