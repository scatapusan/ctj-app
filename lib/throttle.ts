import crypto from "node:crypto"
import { NextResponse } from "next/server"
import type { SupabaseClient } from "@supabase/supabase-js"
import { forget, isLimited, rateLimit } from "@/lib/rate-limit"

/**
 * Attempt limits that hold across servers.
 *
 * lib/rate-limit.ts counts in one server's memory. Vercel runs many, so someone
 * guessing PINs got a fresh allowance from each. This asks the database to
 * count, and its answer is the one that holds: when an admin gives someone a new
 * PIN, their old tries are forgotten everywhere, not only on the server that
 * the admin happened to reach. Until 20261225090000_pin_and_access_security.sql
 * is applied, or when the database doesn't answer, the in-memory count is what's
 * left — the same protection as before, never less.
 */

export interface ThrottleResult {
  ok: boolean
  retryAfter: number
}

interface Rule {
  /** What is being limited, e.g. "pin". */
  scope: string
  /** Who, e.g. a member id or an IP address. Never stored as is. */
  id: string
  limit: number
  windowSeconds: number
}

/** Stored as a keyed hash, so the table holds no emails, ids or IP addresses. */
function storageKey({ scope, id }: Pick<Rule, "scope" | "id">): string {
  const secret = process.env.ADMIN_SESSION_SECRET ?? "ctj"
  return `${scope}:${crypto.createHmac("sha256", secret).update(id).digest("hex").slice(0, 32)}`
}

async function hit(supabase: SupabaseClient, rule: Rule, cost: 0 | 1, local: ThrottleResult): Promise<ThrottleResult> {
  try {
    const { data, error } = await supabase.rpc("throttle_hit", {
      p_key: storageKey(rule),
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
      p_cost: cost,
    })
    if (error) {
      // PGRST202 = the function isn't there yet. Anything else is worth a look.
      if (error.code !== "PGRST202") console.error("throttle_hit error:", error.message)
      return local
    }
    const row = (Array.isArray(data) ? data[0] : data) as { allowed?: boolean; retry_after?: number } | null
    if (row && typeof row === "object" && typeof row.allowed === "boolean") {
      return row.allowed ? { ok: true, retryAfter: 0 } : { ok: false, retryAfter: row.retry_after ?? rule.windowSeconds }
    }
  } catch (error) {
    console.error("throttle_hit failed:", error)
  }
  return local
}

/** Count one attempt, and say whether it is still allowed. */
export function throttle(supabase: SupabaseClient, rule: Rule): Promise<ThrottleResult> {
  return hit(supabase, rule, 1, rateLimit(`${rule.scope}:${rule.id}`, rule.limit, rule.windowSeconds * 1000))
}

/** Look without counting, for limits that only count failures. */
export function peekThrottle(supabase: SupabaseClient, rule: Rule): Promise<ThrottleResult> {
  const { limited, retryAfter } = isLimited(`${rule.scope}:${rule.id}`, rule.limit)
  return hit(supabase, rule, 0, { ok: !limited, retryAfter })
}

/** Wipe the count after a success, so a few typos earlier tonight never add up. */
export async function clearThrottle(supabase: SupabaseClient, rule: Pick<Rule, "scope" | "id">): Promise<void> {
  forget(`${rule.scope}:${rule.id}`)
  try {
    await supabase.rpc("throttle_clear", { p_key: storageKey(rule) })
  } catch {
    // The window ends on its own.
  }
}

/** "Try again in 40 seconds" / "in 12 minutes" / "in 9 hours". */
export function waitLabel(seconds: number): string {
  if (seconds < 90) return `${Math.max(1, Math.round(seconds))} seconds`
  if (seconds > 2 * 60 * 60) return `${Math.ceil(seconds / 60 / 60)} hours`
  return `${Math.ceil(seconds / 60)} minutes`
}

export const refusal = (error: string, { retryAfter }: ThrottleResult): NextResponse =>
  NextResponse.json({ error }, { status: 429, headers: { "Retry-After": String(retryAfter) } })

/** `instead` is what they can do now. It's only said when the wait is too long to stand through. */
export function tooMany(result: ThrottleResult, what = "tries", instead?: string): NextResponse {
  const orElse = instead && result.retryAfter > 60 * 60 ? `, or ${instead}` : ""
  return refusal(`Too many ${what}. Please wait ${waitLabel(result.retryAfter)}${orElse}.`, result)
}
