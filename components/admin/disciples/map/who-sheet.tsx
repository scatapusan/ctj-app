"use client"

import Link from "next/link"
import { disciplerOf, walkingWith } from "@/components/admin/disciples/changes"
import { LastTimes } from "@/components/admin/disciples/last-times"
import { TalkedWhen } from "@/components/public/me/talked-when"
import type { SayTalked } from "@/components/admin/disciples/use-talked"
import { theNames } from "@/components/admin/disciples/words"
import { personHref } from "@/components/admin/people/person-href"
import { callName } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Sheet } from "@/components/ui/sheet"
import type { DisciplePerson, DisciplesResponse } from "@/lib/api-types"

/** About one person on the map: how they're doing with whoever walks with them, and what a leader can do about it. */
export function WhoSheet({
  person,
  data,
  me,
  sayTalked,
  onWeMet,
  onMessage,
  onMove,
  onClose,
}: {
  person: DisciplePerson
  data: DisciplesResponse
  me: string
  sayTalked: SayTalked
  onWeMet: () => void
  onMessage: () => void
  onMove: () => void
  onClose: () => void
}) {
  const discipler = disciplerOf(data, person.memberId)
  const name = callName(person)
  const isMe = person.memberId === me
  const mine = discipler?.memberId === me
  const theirs = walkingWith(data, person.memberId)

  return (
    <Sheet open onClose={onClose} title={isMe ? "You" : `${person.firstName} ${person.lastName}`} size="sm">
      <div className="space-y-5">
        <div className="flex items-center gap-3.5">
          <PersonAvatar name={`${name} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-14 text-lg" />
          <div className="min-w-0 flex-1 leading-snug">
            <p className="text-[17px] font-bold">
              {discipler ? `${mine ? "You disciple" : `${callName(discipler)} disciples`} ${isMe ? "you" : "them"}` : "No discipler yet"}
            </p>
            {theirs.length > 0 && <p className="text-[15px] text-muted-foreground">{`${isMe ? "You disciple" : "Disciples"} ${theNames(theirs)}`}</p>}
          </div>
          <Button variant="outline" size="sm" onClick={onMove} aria-haspopup="dialog">
            {discipler ? "Move" : "Choose"}
          </Button>
        </div>
        <LastTimes person={person} data={data} me={me} className="rounded-xl border-2 border-foreground px-3.5 py-3" />
        {!isMe && (
          <TalkedWhen
            title="Did you talk with them?"
            today={data.today}
            onDay={(day) => {
              onClose()
              void sayTalked(person, "talked", day)
            }}
          />
        )}
        <div className="flex flex-wrap gap-2 border-t-2 border-muted pt-4 [&>*]:flex-1 [&>*]:px-2">
          {!isMe && (
            <>
              <Button size="sm" variant="outline" onClick={onWeMet} aria-haspopup="dialog">
                We met
              </Button>
              <Button size="sm" variant="outline" onClick={onMessage} aria-haspopup="dialog">
                Message
              </Button>
            </>
          )}
          <Button size="sm" variant="outline" asChild>
            <Link href={personHref(person.memberId, "disciples")}>{isMe ? "Your page" : "Their page"}</Link>
          </Button>
        </div>
      </div>
    </Sheet>
  )
}
