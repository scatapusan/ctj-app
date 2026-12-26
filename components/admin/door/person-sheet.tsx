"use client"

import { useState } from "react"
import Link from "next/link"
import type { Mark } from "@/components/admin/door/door-store"
import { callName, PersonName } from "@/components/admin/person-line"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { ConsoleEvent, DoorPerson } from "@/lib/api-types"
import { clockTime, shortDay } from "@/lib/manila"

/** Someone who is already in: who they are, and the way to take it back. */
export function PersonSheet({
  person,
  mark,
  waiting,
  event,
  onUndo,
  onClose,
}: {
  person: DoorPerson
  mark: Mark
  waiting: boolean
  event: ConsoleEvent
  onUndo: () => void
  onClose: () => void
}) {
  // The link to a photo only lasts a few minutes, and the door is open for hours.
  const [photoGone, setPhotoGone] = useState(false)
  const since =
    event.phase === "today" && mark.attendedAt ? `Here since ${clockTime(mark.attendedAt)}.` : `On the list for ${shortDay(event.day)}.`

  return (
    <Sheet
      open
      onClose={onClose}
      title={<PersonName person={person} />}
      description={waiting ? "Not sent yet. It goes by itself when there's signal." : since}
      size="sm"
    >
      {person.photoUrl && !photoGone && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={person.photoUrl}
          alt=""
          onError={() => setPhotoGone(true)}
          className="mb-5 size-28 rounded-lg border-2 border-foreground object-cover"
        />
      )}
      <div className="grid gap-3 pt-1">
        <Button variant="outline" size="lg" onClick={onUndo} aria-label={`Undo check-in for ${callName(person)}`}>
          Undo check-in
        </Button>
        <Button asChild variant="ghost">
          <Link href={`/admin/members/${person.memberId}`}>Open their page</Link>
        </Button>
      </div>
    </Sheet>
  )
}
