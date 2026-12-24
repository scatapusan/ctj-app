import { memo } from "react"
import { PersonName } from "@/components/admin/person-line"
import { GroupTag, Tag } from "@/components/ui/tag"
import type { DoorPerson } from "@/lib/api-types"
import { shortDay } from "@/lib/manila"
import { cn } from "@/lib/utils"

export function Tick({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className={className}>
      <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

interface DoorRowProps {
  person: DoorPerson
  here: boolean
  waiting: boolean
  /** When they came in, for an event that is on today. */
  time: string | null
  /** The search text stays selected for the next name, so the keyboard must stay up. */
  keepFocus: boolean
  onTap: (person: DoorPerson, event: React.MouseEvent) => void
}

/**
 * One person. The whole row is the button.
 *
 * A row never changes size when it is tapped: both versions of the last line
 * are always there, one of them hidden, so nobody below it moves.
 */
export const DoorRow = memo(function DoorRow({ person, here, waiting, time, keepFocus, onTap }: DoorRowProps) {
  const { lastSeen, birthday, isNew } = person
  return (
    <button
      type="button"
      aria-haspopup={here ? "dialog" : undefined}
      onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined}
      onClick={(event) => onTap(person, event)}
      className={cn(
        "flex min-h-[72px] w-full touch-manipulation items-center gap-3 rounded-xl border-2 border-foreground py-2.5 pl-3.5 pr-3 text-left",
        here ? "bg-leaf" : "border-dashed bg-card active:bg-secondary",
        waiting && "border-dashed",
      )}
    >
      <span className="min-w-0 flex-1">
        <PersonName person={person} className="block break-words text-lg leading-[1.2]" />
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <GroupTag group={person.retreat?.category ?? person.group} core={person.core} />
          {isNew && <Tag tone="new">New</Tag>}
          {birthday && <Tag tone="new">Birthday</Tag>}
          <span className="inline-grid min-w-[5.25rem] [&>*]:[grid-area:1/1]">
            {lastSeen && (
              <span className={cn("tabular-nums text-muted-foreground", here && "invisible")}>Last here {shortDay(lastSeen.day)}</span>
            )}
            <span className={cn("font-bold tabular-nums", !here && "invisible")}>
              {waiting ? "Not sent yet" : <><span className="sr-only">Here since </span>{time ?? "Here"}</>}
            </span>
          </span>
        </span>
      </span>
      <span
        className={cn(
          "grid size-[34px] shrink-0 place-items-center rounded-full border-foreground",
          here ? "bg-foreground text-primary" : "border-[5px] bg-card",
        )}
      >
        {here && <Tick className="pop-in size-6" />}
      </span>
    </button>
  )
})

/** Rows standing in for the list, in its own shape, so nothing jumps when it arrives. */
export function DoorRowsLoading() {
  return (
    <div role="status" className="space-y-2">
      <span className="sr-only">Loading the list</span>
      {["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-2/5", "w-1/2"].map((width, i) => (
        <div key={i} aria-hidden="true" className="flex min-h-[72px] items-center gap-3 rounded-xl border-2 border-dashed border-disabled bg-card pl-3.5 pr-3">
          <div className="flex-1 space-y-2.5">
            <div className={cn("skeleton h-4 rounded-sm bg-disabled", width)} />
            <div className="skeleton h-3 w-12 rounded-sm bg-disabled" />
          </div>
          <div className="size-[34px] rounded-full border-[5px] border-disabled" />
        </div>
      ))}
    </div>
  )
}
