import { NextResponse } from "next/server"
import { eventToIcs } from "@/lib/ics"
import { getPublicEvent } from "@/lib/public-events"

/** GET /calendar?event=ID: the event as a file every phone's calendar can open. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const event = await getPublicEvent(url.searchParams.get("event") ?? "")
  if (!event) return NextResponse.redirect(new URL("/", url))
  const link = new URL(`${event.mode === "retreat" ? "/retreat" : "/attend"}?event=${event.id}`, url).toString()
  return new NextResponse(eventToIcs(event, link), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="ctj-${event.day}.ics"`,
      "Cache-Control": "no-store",
    },
  })
}
