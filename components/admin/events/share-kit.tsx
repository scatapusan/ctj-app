"use client"

import { LinkCard } from "@/components/admin/events/link-card"
import { CopyText } from "@/components/ui/copy-text"
import type { ConsoleEvent } from "@/lib/api-types"
import { eventPath } from "@/lib/event-path"
import { inviteForGroup, inviteForParents, inviteForStory } from "@/lib/event-texts"
import { shareText } from "@/lib/share"
import { toast } from "@/lib/toast"

/** The invite, by the phone's share sheet, or copied where there isn't one. */
export async function shareInvite(event: ConsoleEvent, origin: string) {
  const result = await shareText(inviteForGroup(event, origin + eventPath(event)), event.name)
  if (result === "copied") toast.success("Invite copied", { description: "Paste it in the group chat." })
  if (result === "failed") toast.error("Couldn't share it", { description: "Copy one of the messages below instead." })
}

/** Everything needed to tell people about an event, with the details already filled in. */
export function ShareKit({ event, origin }: { event: ConsoleEvent; origin: string }) {
  const link = origin + eventPath(event)
  // A new address for the picture after an edit.
  const facts = [event.name, event.day, event.startTime, event.location].join()
  const stamp = Array.from(facts).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 0)
  return (
    <section aria-labelledby="share" className="space-y-4">
      <h2 id="share" className="title-lg">
        Tell people
      </h2>
      <LinkCard
        name={event.name}
        link={link}
        opens={
          event.mode === "retreat"
            ? "Opens the sign-up form for this retreat."
            : "Opens this event. People can say they're coming, and check in there on the day."
        }
        picture={`/og?event=${event.id}&v=${stamp.toString(36)}`}
        alt={`${event.name}, with its date${event.startTime || event.location ? ", time and place" : ""}`}
      />
      <CopyText title="For the group chat" text={inviteForGroup(event, link)} />
      <CopyText title="For parents" note="Send it from your own account. They'll reply to you." text={inviteForParents(event, link)} />
      <CopyText title="For a story" note="Short enough to put over the picture above." text={inviteForStory(event)} />
    </section>
  )
}
