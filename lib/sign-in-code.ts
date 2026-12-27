import crypto from "node:crypto"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { fingerprint, hasPin, isCodeFresh, nowSeconds, seal, unseal, type AdminSession } from "@/lib/admin-session"
import { afterResponse } from "@/lib/after-response"
import { SENT_COOKIE, SENT_PATH, sentTo } from "@/lib/code-sent"
import { knownAs } from "@/lib/known-browser"
import { leaderWithEmail, type Leader } from "@/lib/leader-check"
import { canSendMail, checkMail, MailFailure, sendMail } from "@/lib/mail"
import { getClientIp } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { peekThrottle, throttle, tooMany } from "@/lib/throttle"
import { isEmail } from "@/lib/validate"

/**
 * Six digits by email, for a leader to sign in with instead of a PIN.
 *
 * Nobody can find out here who leads. A leader's email, a member's and one we've
 * never seen get the same answer, the same cookies and the same wait. Whether the
 * mail server works is asked for all of them, or a failure would give leaders
 * away. The email itself goes out after the answer.
 *
 * Nothing is kept in the database. The browser that asked holds a signed cookie
 * with a keyed fingerprint of the code, so the code works there and nowhere
 * else, and lib/throttle.ts counts. The fingerprint has the leader in it too: an
 * admin who changes a leader's email also stops a code that's on its way to the
 * old one.
 */
export const CODE_COOKIE = "ctj_code"
const COOKIE_PATH = "/api/admin"

const GOOD_FOR_SECONDS = 10 * 60
const TRIES = 5
/** Counts outlive the code they're about. */
const COUNTED_FOR_SECONDS = 15 * 60

interface Asked {
  /** As it was typed. Never whose it is: the cookie is signed, and still anyone can read their own. */
  email: string
  nonce: string
  until: number
  mark: string
}

/** How a signed-in leader can show that it's really them. The console asks in different ways for each. */
export interface Proof {
  /** This server can email a code. */
  codes: boolean
  /** Not everyone who comes in with a code has ever chosen one. */
  hasPin: boolean
  /** They've just typed a code, so they can choose a new PIN without the old one. */
  mayChoosePin: boolean
}

export const proofOf = (session: AdminSession): Proof => ({
  codes: canSendMail(),
  hasPin: hasPin(session),
  mayChoosePin: isCodeFresh(session),
})

/** The code the screens watch for: this one is no use anymore, so ask for another. */
const NEW_CODE = "NEW_CODE"
const askAgain = (error: string) => NextResponse.json({ error, code: NEW_CODE }, { status: 410 })
const unavailable = () => NextResponse.json({ error: "The app isn't working right now. Please try again in a minute." }, { status: 503 })

const markOf = (nonce: string, leader: Leader | null, code: string) => fingerprint(`code:${nonce}:${leader?.id ?? "nobody"}:${code}`)

/** Email a code to the leader with this address, if there is one. The answer never says. `noPin` is only known about somebody who's signed in. */
export async function sendCode(request: Request, email: string, { noPin = false } = {}): Promise<NextResponse> {
  if (!isEmail(email)) return NextResponse.json({ error: "Check the email address." }, { status: 400 })
  if (!canSendMail()) return NextResponse.json({ error: "Codes by email aren't set up here. Use your PIN." }, { status: 409 })
  const supabase = createRouteHandlerClient()
  const refused = await tooManySent(supabase, request, email)
  if (refused) return refused

  let leader: Leader | null
  try {
    ;[leader] = await Promise.all([leaderWithEmail(supabase, email), checkMail()])
  } catch (error) {
    if (error instanceof MailFailure) {
      const instead = noPin ? "An admin can give you a PIN." : "Use your PIN, or ask an admin."
      return NextResponse.json({ error: `We can't send emails right now. ${instead}` }, { status: 503 })
    }
    console.error("sign-in code lookup error:", error)
    return unavailable()
  }

  const code = String(crypto.randomInt(1_000_000)).padStart(6, "0")
  const nonce = crypto.randomBytes(12).toString("base64url")
  const asked: Asked = { email, nonce, until: nowSeconds() + GOOD_FOR_SECONDS, mark: markOf(nonce, leader, code) }
  const store = await cookies()
  const both = { secure: process.env.NODE_ENV === "production", maxAge: GOOD_FOR_SECONDS }
  store.set(CODE_COOKIE, seal(asked), { ...both, httpOnly: true, sameSite: "strict", path: COOKIE_PATH })
  store.set(SENT_COOKIE, sentTo(email), { ...both, sameSite: "lax", path: SENT_PATH })

  if (leader) {
    const to = leader.email
    afterResponse(() => sendMail({ to, ...codeEmail(code) }))
  }
  return NextResponse.json({ ok: true })
}

/** An inbox can only be bothered so often. The address comes first: one that's shut mustn't use up anybody's own. */
async function tooManySent(supabase: SupabaseClient, request: Request, email: string): Promise<NextResponse | null> {
  const known = await knownAs(email)
  const inbox = (scope: string, id: string) => [
    { scope, id, limit: 5, windowSeconds: 30 * 60 },
    { scope: `${scope}-day`, id, limit: 15, windowSeconds: 24 * 60 * 60 },
  ]
  for (const rule of known
    ? // Where they've signed in before, nobody else can have used these up.
      inbox("code-known", known)
    : // A hall full of leaders shares one address.
      [{ scope: "code-ip", id: getClientIp(request), limit: 40, windowSeconds: 30 * 60 }, ...inbox("code", email)]) {
    const allowed = await throttle(supabase, rule)
    // Somebody else may have used up their PIN's tries as well, and with an admin's new one those start over.
    if (!allowed.ok) return tooMany(allowed, "codes", "ask an admin for a new PIN")
  }
  return null
}

/**
 * Whose code this is, or the refusal. It works once.
 *
 * The leader is looked up again: someone who has stopped being one since they
 * asked is a stranger now.
 */
export async function checkCode(request: Request, typed: unknown): Promise<Leader | NextResponse> {
  const code = typeof typed === "string" ? typed.replace(/\D/g, "") : ""
  if (code.length !== 6) return NextResponse.json({ error: "The code has 6 digits." }, { status: 400 })
  const asked = unseal((await cookies()).get(CODE_COOKIE)?.value) as Asked | null
  if (!asked?.nonce || asked.until < nowSeconds()) return askAgain("That code is too old. Ask for a new one.")

  const supabase = createRouteHandlerClient()
  // One allowance for guessing codes and PINs, as in the sign-in with a PIN.
  const address = { scope: "login-ip", id: getClientIp(request), limit: 40, windowSeconds: 15 * 60 }
  const tries = { scope: "code-try", id: asked.nonce, limit: TRIES, windowSeconds: COUNTED_FOR_SECONDS }
  const room = (await knownAs(asked.email)) ? { ok: true, retryAfter: 0 } : await peekThrottle(supabase, address)
  if (!room.ok) return tooMany(room)
  if (!(await throttle(supabase, tries)).ok) return askAgain("That was the last try. Ask for a new code.")

  let leader: Leader | null
  try {
    leader = await leaderWithEmail(supabase, asked.email)
  } catch (error) {
    console.error("sign-in code lookup error:", error)
    return unavailable()
  }
  const right = crypto.timingSafeEqual(Buffer.from(markOf(asked.nonce, leader, code)), Buffer.from(asked.mark))
  if (!leader || !right) {
    await throttle(supabase, address)
    const more = await peekThrottle(supabase, tries)
    if (!more.ok) return askAgain("That's not it, and it was the last try. Ask for a new code.")
    return NextResponse.json({ error: "That's not it. Check the newest email." }, { status: 401 })
  }

  const first = await throttle(supabase, { scope: "code-used", id: asked.nonce, limit: 1, windowSeconds: COUNTED_FOR_SECONDS })
  if (!first.ok) return askAgain("That code has been used already. Ask for a new one.")
  await forgetCode()
  return leader
}

/** They're in, with a code or without. The box for it shouldn't come back. */
export async function forgetCode(): Promise<void> {
  const store = await cookies()
  store.set(CODE_COOKIE, "", { path: COOKIE_PATH, maxAge: 0 })
  store.set(SENT_COOKIE, "", { path: SENT_PATH, maxAge: 0 })
}

const BEFORE = "Here's the code to sign in to the leaders' side of our app. It works for 10 minutes, and only in the browser where you asked for it. Never give it to anyone, not even to another leader."
const AFTER = "If you didn't ask for this, you can ignore it."

/**
 * The code isn't in the subject, and not at the start. A phone shows those on its
 * lock screen, so whoever sat next to it could ask for a code, read it there, and
 * come in as that leader.
 */
function codeEmail(code: string) {
  return {
    subject: "Your CTJ Marikina code",
    text: [BEFORE, code, AFTER].join("\n\n"),
    // Without the meta tag, an iPhone may take the code for a phone number.
    html: `<!doctype html><html lang="en"><head><meta name="format-detection" content="telephone=no"></head>
<body style="margin:0;padding:24px 20px;font:17px/1.5 'Helvetica Neue',Arial,sans-serif;color:#1F2B4D;background:#FFFDF6">
<p style="margin:0 0 20px;max-width:26em">${BEFORE}</p>
<p style="margin:0 0 20px"><span style="display:inline-block;padding:14px 22px;border:2px solid #1F2B4D;border-radius:14px;background:#FFC53D;font-size:40px;line-height:1.1;font-weight:bold;letter-spacing:6px">${code}</span></p>
<p style="margin:0;max-width:26em">${AFTER}</p>
</body></html>`,
  }
}
