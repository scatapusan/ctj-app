import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { inCookie, isChoice, LOOK_COOKIE } from "@/lib/look"

/** The longest that browsers allow. */
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60

/** Remembers how somebody wants it on this phone. POST { look, mode } -> nothing */
export async function POST(request: Request) {
  const choice: unknown = await request.json().catch(() => null)
  if (!isChoice(choice)) return NextResponse.json({ error: "There's no such look." }, { status: 400 })
  // Not httpOnly: the page reads it before it draws anything.
  ;(await cookies()).set(LOOK_COOKIE, inCookie(choice), {
    path: "/",
    maxAge: MAX_AGE_SECONDS,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  })
  return new NextResponse(null, { status: 204 })
}
