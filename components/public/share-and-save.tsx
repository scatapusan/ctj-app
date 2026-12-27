"use client"

import { Button } from "@/components/ui/button"
import { eventPath } from "@/lib/event-path"
import { inviteForFriend, type EventForText } from "@/lib/event-texts"
import { ourAddress } from "@/lib/our-address"
import { saveOnTap } from "@/lib/save-file"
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
    const text = inviteForFriend(event, ourAddress() + eventPath(event))
    const result = await shareText(text, event.name)
    if (result === "copied") toast.success("Copied!", { description: "Paste it in a message to your friend." })
    if (result === "failed") toast.error("Couldn't share it here", { description: "Copy the link at the top of your browser instead." })
  }
  return (
    <div className={cn("grid gap-3", className)}>
      <Button size={primary ? "xl" : "lg"} variant={primary ? "default" : "outline"} onClick={share}>
        Invite a friend
      </Button>
      <Button size="lg" variant="outline" asChild>
        <a href={`/calendar?event=${event.id}`} onClick={saveOnTap}>
          Add to calendar
        </a>
      </Button>
    </div>
  )
}
