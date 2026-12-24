import { NextResponse } from "next/server"
import { forgetPerson, rememberedIds, rememberPeople } from "@/lib/people-cookie"
import { isUuid } from "@/lib/validate"

/**
 * "Tandaan ako sa phone na 'to", and "kalimutan ako".
 *
 * POST   { memberIds }  after a check-in, so next month it's one tap
 * DELETE ?memberId=     forget one person; leave it out to forget everyone
 */
export async function POST(request: Request) {
  const { memberIds } = (await request.json().catch(() => ({}))) as { memberIds?: unknown }
  const ids = (Array.isArray(memberIds) ? memberIds : []).filter(isUuid).slice(0, 4)
  if (ids.length === 0) return NextResponse.json({ error: "Something's missing. Please try again." }, { status: 400 })
  await rememberPeople(ids)
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const memberId = new URL(request.url).searchParams.get("memberId")
  for (const id of memberId ? [memberId] : await rememberedIds()) await forgetPerson(id)
  return NextResponse.json({ ok: true })
}
