import type { PersonBrief } from "@/lib/api-types"
import { PersonAvatar } from "@/components/ui/avatar"
import { GroupTag } from "@/components/ui/tag"
import { manilaDay, shortDay } from "@/lib/manila"
import { fold } from "@/lib/search"
import { cn } from "@/lib/utils"

/** What people call them. */
export const callName = (person: Pick<PersonBrief, "firstName" | "nickname">) => person.nickname || person.firstName

/** "Last here Nov 22" */
export function lastHere(lastSeen: { day: string } | null, today = manilaDay()): string {
  if (!lastSeen) return "Hasn't been to an event yet"
  return lastSeen.day === today ? "Here today" : `Last here ${shortDay(lastSeen.day, today)}`
}

/** 'Bea', then the full name beside it, so both the person and the record are clear. */
export function PersonName({ person, className }: { person: Pick<PersonBrief, "firstName" | "lastName" | "nickname">; className?: string }) {
  const { firstName, lastName, nickname } = person
  // Some people's nickname is just their first name. Once is enough.
  const called = nickname && !`${fold(firstName)} `.startsWith(`${fold(nickname)} `) ? nickname : null
  return (
    <span className={cn("leading-tight", className)}>
      {called && <span className="font-extrabold">{called} </span>}
      <span className={called ? "font-semibold" : "font-extrabold"}>
        {firstName} {lastName}
      </span>
    </span>
  )
}

/**
 * One person in a list: face, name on up to two lines, group, and one more thing
 * worth knowing. Wrap it in a link or a button to make the whole row work.
 */
export function PersonLine({
  person,
  detail,
  tags,
  end,
  className,
}: {
  person: PersonBrief
  detail?: React.ReactNode
  /** More tags after Youth, YA or Core. */
  tags?: React.ReactNode
  end?: React.ReactNode
  className?: string
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-3 text-left", className)}>
      <PersonAvatar name={`${callName(person)} ${person.lastName}`} photoUrl={person.photoUrl} seed={person.memberId} />
      <span className="min-w-0 flex-1">
        <PersonName person={person} className="line-clamp-2 text-[1.0625rem]" />
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <GroupTag group={person.group} core={person.core} />
          {tags}
          {detail && <span className="text-sm text-muted-foreground">{detail}</span>}
        </span>
      </span>
      {end}
    </span>
  )
}

/** The small arrow at the end of a row that opens something. */
export function Chevron({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={cn("size-4 shrink-0", className)}>
      <path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
