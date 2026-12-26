import { NextResponse } from "next/server"
import { requireRole } from "@/lib/admin-auth"
import { readTyped } from "@/lib/studies/study-input"

/** ?ref=jn 15:1-8, as a leader types it: how we write it, and its words, so they can see it's the right one. */
export async function GET(request: Request) {
  const guard = await requireRole("admin", "core")
  if (!guard.ok) return guard.response

  const { read, passage, problem } = await readTyped(new URL(request.url).searchParams.get("ref") ?? "")
  if (problem !== null) return NextResponse.json({ error: problem }, { status: 404 })
  return NextResponse.json({ passage, read })
}
