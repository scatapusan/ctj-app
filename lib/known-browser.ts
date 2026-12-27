import crypto from "node:crypto"
import { cookies } from "next/headers"
import { fingerprint, seal, unseal } from "@/lib/admin-session"

/**
 * Browsers where a leader has signed in before.
 *
 * Wrong tries are counted for the email, whoever types it. So anyone who knows a
 * leader's could use them all up, and the leader would stand at the door locked
 * out. In a browser where they've been in before, their tries are counted apart,
 * and nobody else can use those up.
 *
 * The cookie says that and nothing more. It isn't a sign-in: whoever has it still
 * needs the PIN or a code, with no more tries than anywhere else.
 */
const COOKIE = "ctj_known"
const PATH = "/api/admin"
/** Longer than this, browsers don't keep one. */
const KEPT_SECONDS = 400 * 24 * 60 * 60
/** A laptop at church has a few leaders. */
const MOST = 20

interface Known {
  /** A random name for this browser. */
  browser: string
  /** Fingerprints of their emails. */
  leaders: string[]
}

const markOf = (email: string) => fingerprint(`known:${email}`)

async function read(): Promise<Known | null> {
  const known = unseal((await cookies()).get(COOKIE)?.value) as Partial<Known> | null
  return typeof known?.browser === "string" && Array.isArray(known.leaders) ? (known as Known) : null
}

/** What this browser's tries for this leader are counted under. Null when they've never signed in here. */
export async function knownAs(email: string): Promise<string | null> {
  const known = await read()
  return known?.leaders.includes(markOf(email)) ? `${known.browser}:${email}` : null
}

/** They've just signed in here. */
export async function rememberHere(email: string): Promise<void> {
  const known = await read()
  const mark = markOf(email)
  const leaders = [mark, ...(known?.leaders ?? []).filter((one) => one !== mark)].slice(0, MOST)
  const store = await cookies()
  store.set(COOKIE, seal({ browser: known?.browser ?? crypto.randomBytes(12).toString("base64url"), leaders } satisfies Known), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: PATH,
    maxAge: KEPT_SECONDS,
  })
}
