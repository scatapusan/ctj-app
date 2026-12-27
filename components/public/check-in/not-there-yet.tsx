"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import { eventPath } from "@/lib/event-path"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"

/** Hours before the doors open, a tap on "I'm here already" can be a slip, at home. `name` is for one of several on a phone. */
export function NotThereYet({ event, memberId, name }: { event: Pick<PublicEvent, "id" | "mode">; memberId: string; name?: string }) {
  const [busy, setBusy] = useState(false)
  async function takeBack() {
    if (busy) return
    setBusy(true)
    try {
      await api("/api/attend/check-in", { method: "DELETE", body: { eventId: event.id, memberIds: [memberId] } })
      // All of the page, or a pass that says PRESENT could stay on it. This one asks if they're coming.
      window.location.replace(eventPath(event))
    } catch (error) {
      toast.error(messageOf(error))
      setBusy(false)
    }
  }
  return (
    <Button variant="ghost" size="sm" className="mt-1 w-full whitespace-normal [overflow-wrap:anywhere]" busy={busy} busyLabel="One moment" onClick={takeBack}>
      {name ? `${name} isn't there yet` : "I'm not there yet"}
    </Button>
  )
}
