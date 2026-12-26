import { NextResponse } from "next/server"
import { notSaved } from "@/lib/prayers"
import { getClientIp, rateLimit } from "@/lib/rate-limit"
import { createRouteHandlerClient } from "@/lib/supabase-server"
import { isUuid } from "@/lib/validate"

/**
 * "I prayed", for one that's on the wall: { id, takeBack? }. Only the number is
 * kept, and only whoever wrote it sees it. The phone remembers that it did.
 */
export async function POST(request: Request) {
  // A hall can go through all of them together, from one address.
  if (!rateLimit(`prayed:${getClientIp(request)}`, 600, 60_000).ok) {
    return NextResponse.json({ error: "That's a lot at once. Please wait a minute." }, { status: 429 })
  }
  const { id, takeBack } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  if (isUuid(id)) {
    const { error } = await createRouteHandlerClient().rpc("pray_for", { p_id: id, p_take_back: takeBack === true })
    if (error) return notSaved("count who prayed", error)
  }
  return NextResponse.json({ ok: true })
}
