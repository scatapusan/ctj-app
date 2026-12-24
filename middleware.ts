import { NextResponse, type NextRequest } from "next/server"
import { ASKED_FOR } from "@/lib/asked-for"

/**
 * Notes which console page was asked for, so that a leader who opens a link to
 * the door while signed out lands on the door after signing in. A layout can't
 * see the address by itself.
 *
 * It decides nothing. Who may come in is checked in the page (requireAdminPage)
 * and again in every API route, where the session can really be verified.
 */
export function middleware(request: NextRequest) {
  const headers = new Headers(request.headers)
  headers.set(ASKED_FOR, request.nextUrl.pathname + request.nextUrl.search)
  return NextResponse.next({ request: { headers } })
}

export const config = { matcher: "/admin/:path*" }
