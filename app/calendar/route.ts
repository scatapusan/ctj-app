import { NextResponse } from "next/server"
import { eventPath } from "@/lib/event-path"
import { eventToIcs } from "@/lib/ics"
import { getPublicEvent } from "@/lib/public-events"

/** GET /calendar?event=ID: the event as a file every phone's calendar can open. */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const id = url.searchParams.get("event") ?? ""
  const event = await getPublicEvent(id)
  // Couldn't look: back to the event's own page, which says so and offers another try.
  if (event === undefined) return NextResponse.redirect(new URL(`/attend?event=${id}`, url))
  if (!event) return NextResponse.redirect(new URL("/", url))
  const link = new URL(eventPath(event), url).toString()
  return new NextResponse(eventToIcs(event, link), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="ctj-${event.day}.ics"`,
      "Cache-Control": "no-store",
    },
  })
}
