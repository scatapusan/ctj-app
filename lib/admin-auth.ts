import { headers } from "next/headers"
import { NextResponse } from "next/server"
import { redirect } from "next/navigation"
import { ASKED_FOR } from "@/lib/asked-for"
import { isPinFresh, readSession, type AdminRole, type AdminSession } from "@/lib/admin-session"
import { confirmLeader } from "@/lib/leader-check"

export type RoleGuard = { ok: true; session: AdminSession } | { ok: false; response: NextResponse }

/**
 * The gate on every leader API route. Reads the signed cookie, then confirms
 * with the database that this person is still a leader (lib/leader-check.ts).
 *
 * Returns 403 for BOTH no-session and wrong-role, so an outsider can't tell a
 * real route from one they simply can't use.
 */
export async function requireRole(...allowed: AdminRole[]): Promise<RoleGuard> {
  const guard = await signedIn(...allowed)
  return guard.ok && guard.session.screen ? pinFirst({ screen: true }) : guard
}

/**
 * For the few things the big screen needs. It stands in front of everybody,
 * often with nobody beside it, so on that browser requireRole asks for the PIN.
 */
export const requireRoleOrScreen = () => signedIn("admin", "core")

async function signedIn(...allowed: AdminRole[]): Promise<RoleGuard> {
  const cookie = await readSession()
  if (!cookie) return forbidden()

  const check = await confirmLeader(cookie)
  if (check.status === "unavailable") return { ok: false, response: unavailable() }
  if (check.status === "ended" || !allowed.includes(check.session.role)) return forbidden()
  return { ok: true, session: check.session }
}

/**
 * The database didn't answer. Every leader route says this, for loading and for
 * saving, so it must not sound as if this leader did something wrong.
 */
export const unavailable = () =>
  NextResponse.json({ error: "The app isn't working right now. Please try again in a minute." }, { status: 503 })

/** The error code the console watches for to ask for a PIN and then try again. */
export const PIN_NEEDED = "PIN_NEEDED"

/**
 * For anything a stranger holding a leader's unlocked phone must not get:
 * profiles, phone numbers, guardian details, downloads, deletes. The door list
 * deliberately doesn't use this. It has names and nothing else, and it has to
 * open on the first tap.
 */
export async function requireFreshPin(...allowed: AdminRole[]): Promise<RoleGuard> {
  const guard = await requireRole(...allowed)
  return !guard.ok || isPinFresh(guard.session) ? guard : pinFirst()
}

/** `screen` is when the big screen is what closed it, so that the box can say why it asks again. */
const pinFirst = (why: { screen?: true } = {}): RoleGuard => ({
  ok: false,
  response: NextResponse.json({ error: "Enter your PIN to open this.", code: PIN_NEEDED, ...why }, { status: 401 }),
})

function forbidden(): RoleGuard {
  return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
}

/** The sign-in page, with a way back to what was asked for (see middleware.ts). */
async function signInPage(reason?: "ended"): Promise<string> {
  const wanted = (await headers()).get(ASKED_FOR)
  const query = new URLSearchParams()
  if (reason) query.set("error", reason)
  // The sign-in page decides for itself whether that's somewhere it will send people.
  if (wanted && wanted !== "/admin") query.set("next", wanted)
  return `/admin/login${query.size > 0 ? `?${query}` : ""}`
}

/**
 * Page-level guard for the leader console layouts. Runs in the Node.js runtime,
 * where the Node-crypto session verify works — unlike Edge middleware, which
 * 500s on `crypto.createHmac`. Redirects anyone who isn't a current leader to
 * the sign-in page.
 */
export async function requireAdminPage(): Promise<AdminSession> {
  const cookie = await readSession()
  if (!cookie) redirect(await signInPage())

  const check = await confirmLeader(cookie)
  // If the database is down the page still renders: every number on it comes
  // from an API route that runs the same check, so nothing leaks.
  if (check.status === "unavailable") return cookie
  if (check.status === "ended") redirect(await signInPage("ended"))
  return check.session
}
