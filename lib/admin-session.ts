import crypto from "crypto"
import { cookies } from "next/headers"

export const SESSION_COOKIE = "ctj_admin"

/**
 * How long a leader stays signed in after their last visit.
 *
 * This was 14 days, and the shortest gap between two events in 2026 was 28. So
 * every leader was signed out before every event, and typed a PIN at the door
 * with people waiting. A long session is safe because of two other things: the
 * role is checked against the database on every request (lib/leader-check.ts),
 * and anything personal also needs a recent PIN (PIN_FRESH_SECONDS).
 */
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 100

/** Addresses, phone numbers, downloads and deletes need a PIN typed this recently. */
const PIN_FRESH_SECONDS = 60 * 60 * 12

const RENEW_AFTER_SECONDS = 60 * 60 * 24

export type AdminRole = "admin" | "core"

export interface AdminSession {
  memberId: string
  email: string
  role: AdminRole
  /** Issued-at, seconds since epoch. Moves forward with each visit. */
  iat: number
  /** When the PIN was last typed, seconds since epoch. Does not move with visits. */
  pinAt?: number
  /**
   * Fingerprint of the PIN this session was opened with. When the PIN changes
   * or is reset, the fingerprint no longer matches and the session ends, on
   * every device. Missing on cookies issued before this existed: those have to
   * sign in again.
   */
  pinMark?: string
}

function getSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET
  if (!secret) {
    throw new Error(
      "ADMIN_SESSION_SECRET is not set. Generate one with `openssl rand -hex 32` and add it to your environment."
    )
  }
  return secret
}

function b64urlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input
  return buf
    .toString("base64")
    .replace(/=+$/, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
}

function b64urlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/")
  const padLen = (4 - (padded.length % 4)) % 4
  return Buffer.from(padded + "=".repeat(padLen), "base64")
}

function sign(payload: string, secret: string): string {
  return b64urlEncode(crypto.createHmac("sha256", secret).update(payload).digest())
}

/**
 * A one-way fingerprint of a stored PIN, keyed with the session secret. The
 * cookie can be compared with the database without carrying the PIN or its hash.
 */
export function pinMark(memberId: string, storedPin: string): string {
  return sign(`pin:${memberId}:${storedPin}`, getSecret()).slice(0, 22)
}

/** Encode a session into a signed cookie value: `<base64url(payload)>.<base64url(hmac)>` */
export function encodeSession(session: AdminSession): string {
  const payload = b64urlEncode(JSON.stringify(session))
  const sig = sign(payload, getSecret())
  return `${payload}.${sig}`
}

/** Verify a cookie value and return the session if valid, else null. */
export function decodeSession(token: string | undefined): AdminSession | null {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [payload, sig] = parts

  let secret: string
  try {
    secret = getSecret()
  } catch {
    return null
  }

  const expected = sign(payload, secret)
  // Constant-time compare
  if (
    expected.length !== sig.length ||
    !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  ) {
    return null
  }

  try {
    const session = JSON.parse(b64urlDecode(payload).toString("utf8")) as AdminSession
    if (
      typeof session.memberId !== "string" ||
      typeof session.email !== "string" ||
      (session.role !== "admin" && session.role !== "core") ||
      typeof session.iat !== "number"
    ) {
      return null
    }
    // TTL check
    const now = Math.floor(Date.now() / 1000)
    if (now - session.iat > SESSION_TTL_SECONDS) return null
    return session
  } catch {
    return null
  }
}

/** Read the current session from request cookies (server components / route handlers). */
export async function readSession(): Promise<AdminSession | null> {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value)
}

const nowSeconds = () => Math.floor(Date.now() / 1000)

/** Whether the PIN was typed recently enough to open someone's details. */
export function isPinFresh(session: AdminSession): boolean {
  return nowSeconds() - (session.pinAt ?? 0) <= PIN_FRESH_SECONDS
}

export function needsRenewal(session: AdminSession): boolean {
  return nowSeconds() - session.iat > RENEW_AFTER_SECONDS
}

/** Write the session cookie, stamped as of now. Route handlers only. */
export async function writeSession(session: Omit<AdminSession, "iat">): Promise<void> {
  const store = await cookies()
  store.set(SESSION_COOKIE, encodeSession({ ...session, iat: nowSeconds() }), sessionCookieOptions())
}

/** Cookie attributes used when issuing a session cookie. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  }
}
