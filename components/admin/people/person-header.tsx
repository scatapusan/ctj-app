"use client"

import { useState } from "react"
import { callName } from "@/components/admin/person-line"
import { PersonAvatar } from "@/components/ui/avatar"
import { Sheet } from "@/components/ui/sheet"
import { GroupTag, Tag } from "@/components/ui/tag"
import type { PersonBrief, PersonDetail } from "@/lib/api-types"
import { manilaDay, shortDay } from "@/lib/manila"

export interface HeaderPerson extends PersonBrief {
  admin: boolean
  guest: boolean
  /** Only once their record has loaded. */
  age?: number | null
}

/** "Came to 8 events, last on Nov 22." */
function attendanceLine({ steps, attendance }: PersonDetail, today: string): string {
  const last = attendance
    .filter((entry) => entry.state === "attended" && entry.day <= today)
    .reduce((latest, entry) => (entry.day > latest ? entry.day : latest), "")
  if (!last) return "Hasn't been to an event yet."
  const when = last === today ? "and is here today" : `last on ${shortDay(last, today)}`
  return `Came to ${steps} ${steps === 1 ? "event" : "events"}, ${when}.`
}

export function PersonHeader({ person, detail }: { person: HeaderPerson; detail: PersonDetail | null }) {
  const today = manilaDay()
  const [enlarged, setEnlarged] = useState(false)
  const name = callName(person)
  const fullName = `${person.firstName} ${person.lastName}`
  const invitedBy = detail?.member.invited_by
  const avatar = (
    <PersonAvatar name={`${name} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} className="size-24 text-[30px] lg:size-28" />
  )

  return (
    <header>
      <div className="flex items-center gap-4 lg:gap-5">
        {person.photoUrl ? (
          <button type="button" onClick={() => setEnlarged(true)} aria-label={`Enlarge ${name}'s photo`} className="shrink-0 rounded-full">
            {avatar}
          </button>
        ) : (
          avatar
        )}
        <div className="min-w-0 flex-1">
          {/* As on their pass: what we call them large, the rest of the name under it. */}
          <h1 className="break-words">
            <span className="title-xl block">{name}</span>{" "}
            <span className="mt-0.5 block text-lg font-bold leading-tight">{person.nickname ? fullName : person.lastName}</span>
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {person.age !== undefined && (
              <span className="mr-0.5 text-[0.9375rem] font-bold">{person.age === null ? "No birthday on file" : `${person.age} years old`}</span>
            )}
            <GroupTag group={person.group} />
            {person.core && <Tag tone="core">Core</Tag>}
            {person.admin && <Tag tone="cream">Admin</Tag>}
            {person.guest && <Tag>Guest</Tag>}
          </div>
        </div>
      </div>
      {detail && (
        <p className="mt-3.5 text-muted-foreground">
          {detail.member.birthdate?.slice(5, 10) === today.slice(5) && <strong className="font-extrabold text-accent">Birthday today. </strong>}
          {attendanceLine(detail, today)}
          {invitedBy && ` Invited by ${invitedBy}.`}
        </p>
      )}
      <Sheet open={enlarged} onClose={() => setEnlarged(false)} title={name} size="md">
        {/* A signed link to private storage; nothing for the image optimizer to do. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={person.photoUrl ?? ""} alt={fullName} className="mx-auto max-h-[70vh] w-full rounded-xl border-2 border-foreground object-contain" />
      </Sheet>
    </header>
  )
}
