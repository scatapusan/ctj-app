import { NextResponse } from "next/server"
import type { MyPrayersResponse, PrayerKey } from "@/lib/prayer-types"
import { loadPrayers, logProblem, openedBy } from "@/lib/prayers"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/** More than one phone can have written in 30 days. */
const MOST_KEYS = 500

const isKey = (one: unknown): one is PrayerKey => {
  const { id, key } = (one ?? {}) as Partial<PrayerKey>
  return isUuid(id) && isUuid(key)
}

/**
 * What a phone wrote, by the keys it keeps: { keys: [{ id, key }] }. Where each
 * one is, and how many prayed. What isn't in the answer isn't there anymore.
 */
export async function POST(request: Request) {
  const { keys } = ((await request.json().catch(() => null)) ?? {}) as { keys?: unknown }
  try {
    const { enabled, today, prayers } = await loadPrayers(createRouteHandlerClient())
    // Not an empty list: the phone would think they're all gone.
    if (!enabled) throw null
    const mine = openedBy(Array.isArray(keys) ? keys.slice(0, MOST_KEYS).filter(isKey) : [], prayers)
    return NextResponse.json({ today, prayers: mine } satisfies MyPrayersResponse)
  } catch (error) {
    logProblem("open a phone's own", error)
    return NextResponse.json({ error: "We couldn't look just now. Please try again." }, { status: 500 })
  }
}
