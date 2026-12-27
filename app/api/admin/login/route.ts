import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { pinMark } from "@/lib/admin-session"
import { leaderWithEmail, signIn, type Leader } from "@/lib/leader-check"
import { knownAs } from "@/lib/known-browser"
import { canSendMail } from "@/lib/mail"
import { isPinShape, UNSET_PIN } from "@/lib/pin"
import { countTry, forgetTries, triesAtSignIn, triesWhereKnown } from "@/lib/pin-gate"
import { verifyPinServer } from "@/lib/pin-server"
import { getClientIp } from "@/lib/rate-limit"
import { forgetCode } from "@/lib/sign-in-code"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { throttle, tooMany } from "@/lib/throttle"
import { isEmail } from "@/lib/validate"

/**
 * Leader sign-in: email and PIN. The other way in is a code (code/route.ts).
 *
 * Every refusal says the same thing, whether the email is unknown, belongs to
 * someone who isn't a leader, or the PIN is wrong. Anything more would tell a
 * stranger whose emails are on file. It takes as long, too: comparing a PIN is
 * slow on purpose, so somebody's is compared either way.
 *
 * A four-digit PIN has only ten thousand combinations, so tries are counted for
 * each email and for each address. A browser where they've signed in before has
 * its own, or anybody could lock a leader out by typing their email.
 */
const REFUSED = "That email and PIN don't match. Check both, or ask an admin."
const COULDNT = () => NextResponse.json({ error: "Couldn't sign you in just now. Please try again." }, { status: 503 })

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : ""
  const pin = typeof body.pin === "string" ? body.pin.trim() : ""
  if (!isEmail(email) || !isPinShape(pin)) {
    return NextResponse.json({ error: REFUSED }, { status: 401 })
  }

  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.ADMIN_SESSION_SECRET) {
    console.error("sign-in: SUPABASE_SERVICE_ROLE_KEY or ADMIN_SESSION_SECRET is not set")
    return NextResponse.json({ error: "Sign-in isn't set up on this server." }, { status: 500 })
  }

  const supabase = createRouteHandlerClient()
  const known = await knownAs(email)
  const byEmail = triesAtSignIn(email)
  let own = byEmail
  try {
    // Somebody has signed in here with this email, so looking first tells nobody anything.
    const theirs = known && (await leaderWithEmail(supabase, email))
    if (theirs) own = triesWhereKnown(known, pinMark(theirs.id, theirs.pin))
  } catch (error) {
    console.error("sign-in lookup error:", error)
    return COULDNT()
  }
  const [forIp, forEmail] = await Promise.all([
    own !== byEmail ? { ok: true, retryAfter: 0 } : throttle(supabase, { scope: "login-ip", id: getClientIp(request), limit: 40, windowSeconds: 15 * 60 }),
    countTry(supabase, own),
  ])
  if (!forEmail.ok) return tooMany(forEmail, "tries", canSendMail() ? "sign in with a code" : "ask an admin for a new PIN")
  if (!forIp.ok) return tooMany(forIp)

  let leader: Leader | null
  let anyone: string
  try {
    ;[leader, anyone] = await Promise.all([leaderWithEmail(supabase, email), someoneWithPin(supabase)])
  } catch (error) {
    console.error("sign-in lookup error:", error)
    return COULDNT()
  }
  if (leader?.pin === UNSET_PIN) leader = null

  const valid = await verifyPinServer(supabase, leader?.id ?? anyone, pin)
  if (valid === null) return COULDNT()
  if (!valid || !leader) return NextResponse.json({ error: REFUSED }, { status: 401 })

  await forgetTries(supabase, [...byEmail, ...own])
  await signIn(leader, "pin")
  await forgetCode()
  return NextResponse.json({ ok: true, role: leader.role })
}

async function someoneWithPin(supabase: SupabaseClient): Promise<string> {
  const { data, error } = await supabase.from("members").select("id").neq("pin", UNSET_PIN).limit(1).maybeSingle()
  if (error) throw new Error(error.message)
  return data?.id ?? "00000000-0000-0000-0000-000000000000"
}
