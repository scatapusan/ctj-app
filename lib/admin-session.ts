import crypto from "crypto"
import { cookies } from "next/headers"
import { UNSET_PIN } from "@/lib/pin"

export const SESSION_COOKIE = "ctj_admin"

/**
 * How long a leader stays signed in after their last visit.
 *
 * Events are a month or more apart. With anything shorter than that, every
 * leader would be typing a PIN at the door with people waiting. It is safe
 * because of two other things: the role is checked against the database on
 * every request (lib/leader-check.ts), and anything personal also needs a
 * recent PIN (PIN_FRESH_SECONDS).
 */
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 100

/** Addresses, phone numbers, downloads and deletes need a PIN typed this recently. */
const PIN_FRESH_SECONDS = 60 * 60 * 12

/** For this long after typing a code from their email, a leader can choose a new PIN without the old one. */
const CODE_FRESH_SECONDS = 60 * 15

const RENEW_AFTER_SECONDS = 60 * 60 * 24

export type AdminRole = "admin" | "core"

export interface AdminSession {
  memberId: string
  /** Where their codes go. Once an admin changes it, the sign-in ends (lib/leader-check.ts). */
  email: string
  role: AdminRole
  /** Issued-at, seconds since epoch. Moves forward with each visit. */
  iat: number
  /** When the PIN, or a code from their email, was last typed, seconds since epoch. Does not move with visits. */
  pinAt?: number
  /** When it was a code. */
  codeAt?: number
  /**
   * Fingerprint of the PIN this session was opened with. When the PIN changes
   * or is reset, the fingerprint no longer matches and the session ends, on
   * every device. The old app's cookies have none, so those sign in again.
   */
  pinMark?: string
  /** This browser shows the big screen, in front of everybody. Until a PIN is typed here, that's all it opens. */
  screen?: boolean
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
 * A one-way fingerprint, keyed with the session secret. Without the secret
 * nobody can work out what it was made from, not even by trying everything.
 */
export function fingerprint(text: string): string {
  return sign(text, getSecret()).slice(0, 22)
}

/** The cookie can be compared with the database without carrying the PIN or its hash. */
export function pinMark(memberId: string, storedPin: string): string {
  return fingerprint(`pin:${memberId}:${storedPin}`)
}

/** A signed cookie value: `<base64url(payload)>.<base64url(hmac)>`. Whoever has it can read it, and can't change it. */
export function seal(value: object): string {
  const payload = b64urlEncode(JSON.stringify(value))
  return `${payload}.${sign(payload, getSecret())}`
}

/** What was sealed. Null when it isn't ours, or when anyone has touched it. */
export function unseal(token: string | undefined): Record<string, unknown> | null {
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
    return JSON.parse(b64urlDecode(payload).toString("utf8")) as Record<string, unknown>
  } catch {
    return null
  }
}

export const encodeSession = (session: AdminSession): string => seal(session)

/** Verify a cookie value and return the session if valid, else null. */
export function decodeSession(token: string | undefined): AdminSession | null {
  const session = unseal(token) as AdminSession | null
  if (
    typeof session?.memberId !== "string" ||
    typeof session.email !== "string" ||
    (session.role !== "admin" && session.role !== "core") ||
    typeof session.iat !== "number"
  ) {
    return null
  }
  return nowSeconds() - session.iat > SESSION_TTL_SECONDS ? null : session
}

/** Read the current session from request cookies (server components / route handlers). */
export async function readSession(): Promise<AdminSession | null> {
  return decodeSession((await cookies()).get(SESSION_COOKIE)?.value)
}

export const nowSeconds = () => Math.floor(Date.now() / 1000)

/** Whether the PIN was typed recently enough to open someone's details. */
export function isPinFresh(session: AdminSession): boolean {
  return nowSeconds() - (session.pinAt ?? 0) <= PIN_FRESH_SECONDS
}

export function isCodeFresh(session: AdminSession): boolean {
  return nowSeconds() - (session.codeAt ?? 0) <= CODE_FRESH_SECONDS
}

/** A leader who has only ever come in with a code may never have chosen one. */
export function hasPin(session: AdminSession): boolean {
  return session.pinMark !== pinMark(session.memberId, UNSET_PIN)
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
function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  }
}
