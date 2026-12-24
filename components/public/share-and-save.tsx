"use client"

import { Button } from "@/components/ui/button"
import { inviteForGroup, type EventForText } from "@/lib/event-texts"
import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

/** Bring a friend, and don't forget. The two things to do about an event that isn't today. */
export function ShareAndSave({
  event,
  primary,
  className,
}: {
  event: EventForText & { id: string }
  /** Make sharing the main button on the page. */
  primary?: boolean
  className?: string
}) {
  async function share() {
    const path = event.mode === "retreat" ? "/retreat" : "/attend"
    const text = inviteForGroup(event, `${window.location.origin}${path}?event=${event.id}`)
    const result = await shareText(text, event.name)
    if (result === "copied") toast.success("Copied!", { description: "Paste it in your group chat, or send it to a friend." })
    if (result === "failed") toast.error("Couldn't share it here", { description: "Copy the link at the top of your browser instead." })
  }
  return (
    <div className={cn("grid gap-3", className)}>
      <Button size={primary ? "xl" : "lg"} variant={primary ? "default" : "outline"} onClick={share}>
        Invite a friend
      </Button>
      <Button size="lg" variant="outline" asChild>
        <a href={`/calendar?event=${event.id}`}>Add to calendar</a>
      </Button>
    </div>
  )
}
