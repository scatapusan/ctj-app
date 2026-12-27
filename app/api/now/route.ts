import { NextResponse } from "next/server"

export const dynamic = "force-dynamic"

/** What time it is. For a page that stays open on a phone whose own clock may be off, and to see whether anything gets through. */
export const GET = () => NextResponse.json({ now: Date.now() }, { headers: { "cache-control": "no-store" } })
