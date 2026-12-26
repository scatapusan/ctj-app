import crypto from "node:crypto"
import { cookies } from "next/headers"
import { isUuid } from "@/lib/validate"

/**
 * "Remember me on this phone": the people who use this phone, so next month
 * they check in with one tap instead of typing an email, and My page only has
 * to ask for their PIN.
 *
 * A cookie set by the server, not localStorage. Safari clears a site's
 * localStorage after seven days without a visit, and events are at least four
 * weeks apart, so every iPhone would have forgotten by the next one.
 *
 * It holds signed member ids and nothing else: no name, no email. All it can do
 * is check those people in to today's event and greet them by first name. It
 * never opens a profile, and it is signed for this purpose alone, so it can't be
 * passed off as a leader's session.
 */

const COOKIE = "ctj_people"
const MAX_PEOPLE = 4
const MAX_AGE_SECONDS = 60 * 60 * 24 * 400 // the longest browsers allow

function sign(payload: string): string | null {
  const secret = process.env.ADMIN_SESSION_SECRET
  if (!secret) return null
  return crypto.createHmac("sha256", secret).update(`remembered-people:${payload}`).digest("base64url")
}

function decode(value: string | undefined): string[] {
  const [payload, signature] = value?.split(".") ?? []
  if (!payload || !signature) return []
  const expected = sign(payload)
  if (!expected || expected.length !== signature.length) return []
  if (!crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))) return []
  return Buffer.from(payload, "base64url").toString("utf8").split(",").filter(isUuid)
}

export async function rememberedIds(): Promise<string[]> {
  return decode((await cookies()).get(COOKIE)?.value)
}

async function write(ids: string[]): Promise<void> {
  const store = await cookies()
  if (ids.length === 0) {
    store.delete(COOKIE)
    return
  }
  const payload = Buffer.from(ids.join(","), "utf8").toString("base64url")
  const signature = sign(payload)
  if (!signature) return
  store.set(COOKIE, `${payload}.${signature}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  })
}

/** Newest first; the oldest drops off past four. Also pushes the expiry out again. */
export async function rememberPeople(ids: string[]): Promise<void> {
  const next = [...new Set([...ids, ...(await rememberedIds())])].slice(0, MAX_PEOPLE)
  await write(next)
}

export async function forgetPeople(ids: string[]): Promise<void> {
  await write((await rememberedIds()).filter((known) => !ids.includes(known)))
}
