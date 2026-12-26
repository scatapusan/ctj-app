import type { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { peekThrottle, refusal, throttle, waitLabel, type ThrottleResult } from "@/lib/throttle"

/**
 * Limits for one address, which may be a whole room.
 *
 * Everyone at an event is on the church Wi-Fi, and to us that's one address. The
 * most we've had is fifty people, so these count on a hundred. Somebody on stage
 * says "check in now", or "sign up now", or "open your page now". They all do,
 * within a minute or two, and tap again when nothing seems to happen.
 *   - Most of them are on our list. Each phone asks us two or three things.
 *   - First-timers aren't, and find that out three times: with their email, with
 *     their number and with a parent's, as the page tells them to.
 *   - One in three gets their PIN or their birthday wrong, once or twice.
 *   - For a retreat, half of them add a photo of themselves as a child.
 *
 * Nobody there may be turned away because of the others. All that's left to stop
 * is a script. It never gets tired, so wherever it could find something out, or
 * put people on our list who don't exist, the day has a limit as well. A night
 * like that doesn't come near it.
 */
const REQUESTS_A_MINUTE = 300

/** The refusal for more requests in a minute than a full room makes. Null when it's fine. */
export function moreThanARoom(request: Request, what: string): NextResponse | null {
  return tooManyOfUs([rateLimit(`${what}:${getClientIp(request)}`, REQUESTS_A_MINUTE, 60_000)])
}

/** What everyone at an address has together. */
export interface RoomLimit {
  /** What is being limited, e.g. "lookup-miss". */
  scope: string
  limit: number
  windowSeconds: number
  aDay: number
}

/** Whether they've used it up, without counting. Returns the refusal, or null. */
export const peekRoom = async (supabase: SupabaseClient, request: Request, limit: RoomLimit) =>
  tooManyOfUs(await Promise.all(both(request, limit).map((one) => peekThrottle(supabase, one))))

/** Count one. Returns the refusal, or null. */
export const countInRoom = async (supabase: SupabaseClient, request: Request, limit: RoomLimit) =>
  tooManyOfUs(await Promise.all(both(request, limit).map((one) => throttle(supabase, one))))

function both(request: Request, { scope, limit, windowSeconds, aDay }: RoomLimit) {
  const id = getClientIp(request)
  return [
    { scope, id, limit, windowSeconds },
    { scope: `${scope}-day`, id, limit: aDay, windowSeconds: 24 * 60 * 60 },
  ]
}

/** It isn't their own doing, and a leader can put anyone on the list. */
function tooManyOfUs(results: ThrottleResult[]): NextResponse | null {
  const full = results.find((one) => !one.ok)
  return full ? refusal(`Too many people at once. Please wait ${waitLabel(full.retryAfter)}, or ask a leader to help.`, full) : null
}
