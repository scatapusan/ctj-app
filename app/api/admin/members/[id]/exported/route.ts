import { NextResponse } from "next/server"
import { requireFreshPin } from "@/lib/admin-auth"
import { logAction } from "@/lib/leader-log"
import { isUuid } from "@/lib/validate"

/**
 * "Export their record" makes its file on the leader's own device, from what's on
 * the page. This only notes that somebody did, like every other download.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireFreshPin("admin", "core")
  if (!guard.ok) return guard.response
  const { id } = await params
  if (isUuid(id)) await logAction(guard.session, "export_person", { subjectId: id })
  return NextResponse.json({ ok: true })
}
