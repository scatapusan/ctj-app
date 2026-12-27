"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { api, messageOf } from "@/lib/api-client"
import { eventPath } from "@/lib/event-path"
import { lastSaid, tellOtherTabs, whenOtherTabsSay } from "@/lib/other-tabs"
import type { PublicEvent } from "@/lib/public-events"
import { toast } from "@/lib/toast"

/** Hours before the doors open, a tap on "I'm here already" can be a slip, at home. `name` is for one of several on a phone. */
export function NotThereYet({ event, memberId, name }: { event: Pick<PublicEvent, "id" | "mode">; memberId: string; name?: string }) {
  const [busy, setBusy] = useState(false)
  // The same pass can be open in another tab, or one Back away, and would go on saying PRESENT, at the door as well.
  useEffect(() => {
    // Not by the clock: a phone's can be put right in between.
    const known = lastSaid("takenBack")
    const look = () => {
      if (document.visibilityState === "visible" && lastSaid("takenBack") !== known) window.location.reload()
    }
    const stop = whenOtherTabsSay("takenBack", look)
    document.addEventListener("visibilitychange", look)
    window.addEventListener("pageshow", look)
    return () => {
      stop()
      document.removeEventListener("visibilitychange", look)
      window.removeEventListener("pageshow", look)
    }
  }, [])

  async function takeBack() {
    if (busy) return
    setBusy(true)
    try {
      await api("/api/attend/check-in", { method: "DELETE", body: { eventId: event.id, memberIds: [memberId] } })
      tellOtherTabs("takenBack")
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
