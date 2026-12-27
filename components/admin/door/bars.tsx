"use client"

import type { DoorState } from "@/components/admin/door/door-store"
import { StaleNote } from "@/components/ui/load-error"
import { cn } from "@/lib/utils"

function Close({ label, onClick }: { label: string; onClick: React.MouseEventHandler }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="grid size-11 shrink-0 place-items-center rounded-full">
      <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
        <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </button>
  )
}

export interface JustMarked {
  title: string
  detail: string
  /** Left out when the mark isn't this leader's to take back. */
  onUndo?: React.MouseEventHandler
  onClose: React.MouseEventHandler
}

interface BarsProps {
  state: DoorState
  marked: JustMarked | null
  /** "2 check-ins are", if anything is waiting on this phone. */
  waiting: string | null
  /** The phone's keyboard is up, so there's no bottom of the screen to speak of. */
  typing: boolean
  onRetry: () => void
  onProblemRead: () => void
  onNoteRead: () => void
}

/**
 * Everything the door has to say, in one place above the tab bar. Never in the
 * list: a message appearing up there would push the names down mid-tap.
 *
 * While a leader types, what's left of the screen is the search and the first
 * results. The bar then lies over the count, inside the header, where it can't
 * be on top of the next person's name. There's room for one message there.
 */
export function Bars({ state, marked, waiting, typing, onRetry, onProblemRead, onNoteRead }: BarsProps) {
  const problem = state.problem && (
    <div role="alert" className="flex items-center gap-1 rounded-xl border-2 border-destructive bg-card py-1.5 pl-4 pr-1.5 text-destructive">
      <p className="min-w-0 flex-1 break-words py-1 text-[0.9375rem] font-bold leading-snug">{state.problem}</p>
      <Close label="Close this message" onClick={onProblemRead} />
    </div>
  )
  const justMarked = marked && (
    <div className={cn("on-ink flex items-center gap-1 rounded-2xl bg-foreground pr-1.5 text-background", typing ? "pl-2" : "py-2 pl-4")}>
      <div className="min-w-0 flex-1 py-0.5 leading-snug">
        <p className={cn("text-[1.0625rem] font-extrabold leading-tight", typing ? "truncate" : "line-clamp-2 break-words")}>{marked.title}</p>
        <p className="text-sm font-semibold tabular-nums text-on-ink">{marked.detail}</p>
      </div>
      {marked.onUndo && (
        <button
          type="button"
          onClick={marked.onUndo}
          className="min-h-12 shrink-0 touch-manipulation rounded-lg bg-primary px-5 text-base font-extrabold text-foreground hover:bg-primary-hover"
        >
          Undo
        </button>
      )}
      <Close label="Close" onClick={marked.onClose} />
    </div>
  )
  const note = state.note && (
    <div role="status" className="flex items-center gap-1 rounded-xl border-2 border-foreground bg-secondary py-1.5 pl-4 pr-1.5 text-foreground">
      <p className="min-w-0 flex-1 break-words py-1 text-sm font-bold leading-snug">{state.note}</p>
      <Close label="Close this message" onClick={onNoteRead} />
    </div>
  )
  const quiet = waiting ? (
    <p className="rounded-lg border-2 border-dashed border-foreground bg-secondary px-3.5 py-2 text-sm font-bold leading-snug text-foreground">
      {state.noSignal && "No signal. "}
      {waiting} waiting on this phone.
    </p>
  ) : (
    state.error &&
    state.people && (
      <div className="overflow-hidden rounded-lg border-2 border-foreground text-foreground">
        <StaleNote message="Couldn't refresh the list." onRetry={onRetry} />
      </div>
    )
  )

  if (typing) {
    const first = problem || justMarked || note || quiet
    // Whole sentences need the room the event's name takes up. The others leave it alone.
    const long = first && (first === problem || first === note)
    return (
      first && (
        <div
          data-bars
          // Without this a tap on Undo would put the keyboard away.
          onMouseDown={(event) => event.preventDefault()}
          // Always over the whole of what's under it: the count and its button, or all of the header.
          className={cn(
            "absolute -inset-x-4 -bottom-3.5 flex flex-col bg-foreground px-2 lg:inset-x-0 lg:bottom-0 lg:rounded-2xl lg:py-2",
            long ? "-top-40 justify-end py-2 lg:top-0" : "top-0 justify-center lg:top-auto",
          )}
        >
          {first}
        </div>
      )
    )
  }
  return (
    <div
      data-bars
      className="above-the-tabs pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-30 lg:bottom-6 lg:left-60 print:hidden"
    >
      <div className="mx-auto max-w-6xl px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 lg:px-8">
        <div className="mx-auto w-full max-w-lg space-y-2 [&>*]:pointer-events-auto">
          {quiet}
          {note}
          {problem}
          {justMarked}
        </div>
      </div>
    </div>
  )
}
