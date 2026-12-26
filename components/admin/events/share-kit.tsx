"use client"

import { useState } from "react"
import { fileNameFor } from "@/components/admin/events/planning"
import { Button } from "@/components/ui/button"
import { CopyText } from "@/components/ui/copy-text"
import { Skeleton } from "@/components/ui/skeleton"
import type { ConsoleEvent } from "@/lib/api-types"
import { eventPath } from "@/lib/event-path"
import { inviteForGroup, inviteForParents, inviteForStory } from "@/lib/event-texts"
import { copyText, shareText } from "@/lib/share"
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
  return (
    <section aria-labelledby="share" className="space-y-4">
      <h2 id="share" className="title-lg">
        Tell people
      </h2>
      <LinkCard event={event} link={link} />
      <CopyText title="For the group chat" text={inviteForGroup(event, link)} />
      <CopyText title="For parents" note="Send it from your own account. They'll reply to you." text={inviteForParents(event, link)} />
      <CopyText title="For a story" note="Short enough to put over the picture above." text={inviteForStory(event)} />
    </section>
  )
}

/** The link, and the picture a chat shows under it. */
function LinkCard({ event, link }: { event: ConsoleEvent; link: string }) {
  const [picture, setPicture] = useState<"loading" | "ready" | "failed">("loading")
  // Browsers keep the picture for an hour. A new address after an edit gets a new one.
  const facts = [event.name, event.day, event.startTime, event.location].join()
  const stamp = Array.from(facts).reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 0)
  const src = `/og?event=${event.id}&v=${stamp.toString(36)}`

  async function copyLink() {
    if (await copyText(link)) toast.success("Link copied")
    else toast.error("Couldn't copy it", { description: "Press and hold the link to copy it yourself." })
  }

  return (
    <div className="rounded-xl border-2 border-foreground bg-card p-4">
      <h3 className="title-md">The link</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {event.mode === "retreat" ? "Opens the sign-up form for this retreat." : "Opens this event. People can say they're coming, and check in there on the day."}{" "}
        In a chat it shows this picture.
      </p>
      <div className="relative mt-3 aspect-[1200/630] max-w-md overflow-hidden rounded-lg border-2 border-foreground">
        {picture === "loading" && <Skeleton className="absolute inset-0 rounded-none" />}
        {picture === "failed" ? (
          <p className="grid h-full place-items-center p-4 text-center text-[15px] font-bold">
            The picture didn&apos;t load. The link still works.
          </p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt={`${event.name}, with its date${event.startTime || event.location ? ", time and place" : ""}`}
            width={1200}
            height={630}
            onLoad={() => setPicture("ready")}
            onError={() => setPicture("failed")}
            className="relative block h-full w-full"
          />
        )}
      </div>
      <p className="mt-3 select-text break-all rounded-lg bg-secondary px-3.5 py-3 text-[15px] leading-relaxed">{link}</p>
      <div className="mt-3 flex flex-wrap gap-2.5">
        <Button size="sm" variant="outline" onClick={copyLink}>
          Copy link
        </Button>
        {picture === "ready" && (
          <Button size="sm" variant="outline" asChild>
            <a href={src} download={`${fileNameFor(event.name)}.png`}>
              Save the picture
            </a>
          </Button>
        )}
      </div>
    </div>
  )
}
