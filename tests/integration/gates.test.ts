import { readdirSync } from "node:fs"
import { join, relative } from "node:path"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("next/headers", async () => {
  const { jar } = await import("./app")
  return { cookies: async () => jar }
})

import { clearCookies, cookieValue, jar, reply, request, startApp } from "./app"
import { SESSION_COOKIE } from "@/lib/admin-session"
import { __resetRateLimit } from "@/lib/rate-limit"
import { POST as login } from "@/app/api/admin/login/route"
import { POST as bigScreen } from "@/app/api/admin/screen/route"

startApp()

/**
 * Every leader route, found by looking, so a new one can't be forgotten.
 */
const ROOT = join(process.cwd(), "app", "api")
const routes = ["admin", "sheets"].flatMap((area) =>
  readdirSync(join(ROOT, area), { recursive: true, encoding: "utf8" })
    .filter((file) => file.endsWith("route.ts"))
    .map((file) => relative(ROOT, join(ROOT, area, file))),
)
/**
 * Open to the signed-out by design. login/code sends a code to a leader's email,
 * and takes it: like the PIN, that's how someone gets signed in. It gives a
 * stranger the same answer for every email, and counts how often anyone asks and
 * guesses (lib/sign-in-code.ts, sign-in-code.test.ts).
 */
const PUBLIC = new Set(["admin/login/route.ts", "admin/login/code/route.ts", "admin/logout/route.ts", "admin/me/route.ts"])
/** For admins only. A core leader must be refused. */
const ADMIN_ONLY = [
  "POST admin/invite/route.ts",
  "POST sheets/export/route.ts",
  "POST sheets/init/route.ts",
  "DELETE admin/members/[id]/route.ts",
  "DELETE admin/events/[id]/route.ts",
  "DELETE admin/attendance/route.ts",
  "DELETE admin/attendance/photos/route.ts",
  "GET admin/repairs/route.ts",
  "GET admin/log/route.ts",
  "GET admin/mail/route.ts",
  "POST admin/mail/route.ts",
  "POST admin/repairs/route.ts",
]
/**
 * Names and nothing else, so no PIN is asked. Everything not listed here must want
 * a recent one. (new-pin wants more: a code from their email, minutes ago.)
 */
const NAMES_ONLY = new Set([
  "GET admin/checkin/route.ts",
  "POST admin/checkin/route.ts",
  "DELETE admin/checkin/route.ts",
  "POST admin/checkin/new/route.ts",
  "GET admin/events/route.ts",
  "POST admin/events/route.ts",
  "PATCH admin/events/[id]/route.ts",
  "POST admin/events/[id]/door/route.ts",
  "DELETE admin/events/[id]/door/route.ts",
  "GET admin/events/[id]/recap/route.ts",
  "GET admin/home/route.ts",
  "GET admin/prayers/waiting/route.ts",
  "GET admin/members/route.ts",
  "POST admin/members/route.ts",
  "GET admin/follow-ups/route.ts",
  "POST admin/follow-ups/route.ts",
  "DELETE admin/follow-ups/route.ts",
  // How a leader gives their PIN, or a code sent to their own email instead.
  "POST admin/confirm-pin/route.ts",
  "POST admin/confirm-pin/code/route.ts",
  "PUT admin/confirm-pin/code/route.ts",
  // Closes everything else in that browser.
  "POST admin/screen/route.ts",
  "GET admin/disciples/route.ts",
  "POST admin/disciples/route.ts",
  "DELETE admin/disciples/route.ts",
  "PATCH admin/disciples/names/route.ts",
  "POST admin/talks/route.ts",
  "DELETE admin/talks/route.ts",
  "POST admin/lifelines/route.ts",
  "PATCH admin/lifelines/[id]/route.ts",
  // When it met and who was there, by id: more of what comes with admin/disciples (meetings.test.ts says exactly what).
  "GET admin/lifelines/[id]/route.ts",
  "POST admin/meetups/route.ts",
  "DELETE admin/meetups/[id]/route.ts",
  "GET admin/studies/route.ts",
  "POST admin/studies/route.ts",
  "GET admin/studies/passage/route.ts",
  "GET admin/studies/[id]/route.ts",
  "PATCH admin/studies/[id]/route.ts",
  "DELETE admin/studies/[id]/route.ts",
])

/** All that's left in a browser that shows the big screen, in front of everybody: what's on it, and a way to give a PIN. */
const ON_THE_SCREEN = new Set([
  "GET admin/events/route.ts",
  // Taps that waited for signal on that laptop. For the door's own list it wants the PIN (admin-sign-in.test.ts).
  "POST admin/checkin/route.ts",
  "DELETE admin/checkin/route.ts",
  "POST admin/screen/route.ts",
  "POST admin/confirm-pin/route.ts",
  "POST admin/confirm-pin/code/route.ts",
  "PUT admin/confirm-pin/code/route.ts",
])

type Handler = (request: Request, context: { params: Promise<{ id: string }> }) => Promise<Response>
const ID = "00000000-0000-4000-8000-000000000001"

async function handlers() {
  const found: { name: string; call: () => Promise<Response> }[] = []
  for (const file of routes) {
    if (PUBLIC.has(file)) continue
    const mod = (await import(join(ROOT, file))) as Record<string, Handler>
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
      if (typeof mod[method] !== "function") continue
      const url = `/?eventId=${ID}&id=${ID}&memberId=${ID}&attendanceId=${ID}`
      found.push({
        name: `${method} ${file}`,
        call: () => mod[method](request(method, method === "GET" ? undefined : {}, { url }), { params: Promise.resolve({ id: ID }) }),
      })
    }
  }
  return found
}

beforeEach(() => {
  clearCookies()
  __resetRateLimit()
})

describe("every leader route", () => {
  it("refuses someone who isn't signed in", async () => {
    const all = await handlers()
    expect(all.length).toBeGreaterThan(20)
    for (const { name, call } of all) expect((await call()).status, name).toBe(403)
  })

  it("that is for admins refuses a core leader", async () => {
    await login(request("POST", { email: "core@example.com", pin: "1357" }))
    const all = new Map((await handlers()).map((handler) => [handler.name, handler]))
    for (const name of ADMIN_ONLY) {
      expect(all.has(name), `${name} exists`).toBe(true)
      expect((await all.get(name)!.call()).status, name).toBe(403)
    }
  })

  it("asks for a recent PIN unless it only ever returns names", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    try {
      await login(request("POST", { email: "admin@example.com", pin: "2468" }))
      vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000)
      const session = cookieValue(SESSION_COOKIE)!
      for (const { name, call } of await handlers()) {
        jar.set(SESSION_COOKIE, session)
        const { status } = await call()
        if (NAMES_ONLY.has(name)) expect(status, name).not.toBe(401)
        else expect(status, name).toBe(401)
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it("wants the PIN again in the browser that shows the big screen, however fresh the last one is", async () => {
    await login(request("POST", { email: "admin@example.com", pin: "2468" }))
    expect((await bigScreen()).status).toBe(200)
    const session = cookieValue(SESSION_COOKIE)!
    for (const { name, call } of await handlers()) {
      jar.set(SESSION_COOKIE, session)
      const answer = await reply(await call())
      if (ON_THE_SCREEN.has(name)) expect(answer.body?.code, name).not.toBe("PIN_NEEDED")
      else expect([answer.status, answer.body?.code], name).toEqual([401, "PIN_NEEDED"])
    }
  })
})
