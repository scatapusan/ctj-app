import { NextResponse } from "next/server"
import { forgetPeople, rememberPeople } from "@/lib/people-cookie"
import { isUuid } from "@/lib/validate"

/**
 * "Remember me on this phone", and "forget me".
 *
 * POST   { memberIds }  after a check-in, so next month it's one tap
 * DELETE ?memberId=     once for each person to forget
 */
export async function POST(request: Request) {
  const { memberIds } = (await request.json().catch(() => ({}))) as { memberIds?: unknown }
  const ids = (Array.isArray(memberIds) ? memberIds : []).filter(isUuid).slice(0, 4)
  if (ids.length === 0) return NextResponse.json({ error: "Something's missing. Please try again." }, { status: 400 })
  await rememberPeople(ids)
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  await forgetPeople(new URL(request.url).searchParams.getAll("memberId"))
  return NextResponse.json({ ok: true })
}
