import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { countInRoom, peekRoom } from "@/lib/full-room"
import { checkPin } from "@/lib/pin-server"
import { clearThrottle, throttle, tooMany, type ThrottleResult } from "@/lib/throttle"

/** The code the profile screens watch for to offer "choose your PIN". */
export const PIN_NOT_SET = "PIN_NOT_SET"

type Limit = Parameters<typeof throttle>[1]

/**
 * Ten thousand PINs have four digits. At ten tries every fifteen minutes, a
 * script gets through them all in a week and a half. So a day has a limit too:
 * nobody forgets their own PIN forty times, and a script would need most of a year.
 */
const tries = (scope: string, id: string, limit: number): Limit[] => [
  { scope, id, limit, windowSeconds: 15 * 60 },
  { scope: `${scope}-day`, id, limit: 40, windowSeconds: 24 * 60 * 60 },
]
/** At their own page, whichever part of it asks. */
const triesAtMyPage = (memberId: string) => tries("pin", memberId, 10)
export const triesAtSignIn = (email: string) => tries("login", email, 8)
/**
 * The same in a browser where they've signed in before: see lib/known-browser.ts.
 * `pinMark` is of the PIN they have now, so with a new one from an admin they
 * start afresh there too.
 */
export const triesWhereKnown = (known: string, pinMark: string) => tries("login-known", `${known}:${pinMark}`, 8)
/**
 * At "Your PIN first", in the console. Counted for that browser: whoever plays
 * with the laptop at the front mustn't lock its leader out on their own phone.
 */
export const triesAtDetails = (known: string) => tries("confirm-pin", known, 8)

/** Count one try against each limit, the short one first. The last answer is the refusal, if there is one. */
export async function countTry(supabase: SupabaseClient, limits: Limit[]): Promise<ThrottleResult> {
  let result: ThrottleResult = { ok: true, retryAfter: 0 }
  for (const limit of limits) {
    result = await throttle(supabase, limit)
    if (!result.ok) return result
  }
  return result
}

/** They got it right, so earlier slips don't add up. */
export async function forgetTries(supabase: SupabaseClient, limits: Limit[]): Promise<void> {
  await Promise.all(limits.map((limit) => clearThrottle(supabase, limit)))
}

/** An admin has just given them a new PIN. It has to work now, however often the old one was tried. */
export const forgetAllTries = (supabase: SupabaseClient, { id, email }: { id: string; email: string }) =>
  forgetTries(supabase, [...triesAtMyPage(id), ...triesAtSignIn(email)])

/** Wrong ones from one address, whoever they're about. Trying one easy PIN on everybody ends at three hundred a day. */
export const wrongOnes = (scope: string) => ({ scope, limit: 100, windowSeconds: 15 * 60, aDay: 300 })

/**
 * Whether someone has had too many goes at guessing a PIN or a birthday.
 * Returns the refusal, or null when they may try.
 *
 * Every try counts against the person before it's checked, so a hundred sent at
 * once are stopped too. Clear that count when they get it right. Against the
 * address, count only the wrong ones (`wrongOnes`), afterwards: a whole room
 * shares the church Wi-Fi, and everyone getting it right must never lock out the
 * next one.
 */
export async function tooManyGuesses(
  supabase: SupabaseClient,
  request: Request,
  { person, address, instead }: { person: Limit[]; address: string; /** What to do in place of waiting all day. */ instead?: string },
): Promise<NextResponse | null> {
  // First, so that tries from an address that's shut don't use up anybody's own.
  const refused = await peekRoom(supabase, request, wrongOnes(address))
  if (refused) return refused
  const own = await countTry(supabase, person)
  return own.ok ? null : tooMany(own, "tries", instead)
}

/**
 * One gate for everything a member does with their own PIN, with one shared
 * allowance, per person, whichever door is being tried and from wherever.
 * Returns null when the PIN is right.
 */
export async function pinGate(
  supabase: SupabaseClient,
  request: Request,
  memberId: string,
  pin: string,
): Promise<NextResponse | null> {
  const person = triesAtMyPage(memberId)
  const refused = await tooManyGuesses(supabase, request, { person, address: "pin-ip", instead: "ask a leader for a new PIN" })
  if (refused) return refused

  const result = await checkPin(supabase, memberId, pin)
  if (result === "ok") {
    await forgetTries(supabase, person)
    return null
  }
  if (result === "unset") {
    return NextResponse.json({ error: "You haven't chosen a PIN yet.", code: PIN_NOT_SET }, { status: 409 })
  }
  if (result === "error") return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
  await countInRoom(supabase, request, wrongOnes("pin-ip"))
  return NextResponse.json({ error: "That's not your PIN. Try again." }, { status: 401 })
}
