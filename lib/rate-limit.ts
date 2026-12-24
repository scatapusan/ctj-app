// In-memory fixed-window limiter. Serverless instances are ephemeral and not
// shared, so on its own this is per-instance only. lib/throttle.ts wraps it with
// a count kept in the database; use that for anything worth attacking.

interface Bucket {
  count: number
  resetAt: number
}

const buckets = new Map<string, Bucket>()

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfter: number } {
  const now = Date.now()

  // Opportunistic prune so the map can't grow without bound on a long-lived instance.
  if (buckets.size > 5000) {
    buckets.forEach((b, k) => {
      if (now > b.resetAt) buckets.delete(k)
    })
  }

  const bucket = buckets.get(key)
  if (!bucket || now > bucket.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    return { ok: true, retryAfter: 0 }
  }

  bucket.count++
  if (bucket.count > limit) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) }
  }
  return { ok: true, retryAfter: 0 }
}

/** Whether a key is already over its limit, without counting this look. */
export function isLimited(key: string, limit: number): { limited: boolean; retryAfter: number } {
  const bucket = buckets.get(key)
  const now = Date.now()
  if (!bucket || now > bucket.resetAt || bucket.count < limit) return { limited: false, retryAfter: 0 }
  return { limited: true, retryAfter: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) }
}

export function forget(key: string): void {
  buckets.delete(key)
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for")
  if (xff) return xff.split(",")[0]!.trim()
  return request.headers.get("x-real-ip") ?? "unknown"
}

/** Test-only: clear all buckets between cases. */
export function __resetRateLimit(): void {
  buckets.clear()
}
