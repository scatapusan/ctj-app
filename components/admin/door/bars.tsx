"use client"

import type { DoorState } from "@/components/admin/door/door-store"
import { useKeyboardHeight } from "@/components/admin/door/use-keyboard-height"
import { StaleNote } from "@/components/ui/load-error"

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

/**
 * Everything the door has to say, in one place above the tab bar. Never in the
 * list: a message appearing up there would push the names down mid-tap.
 */
export function Bars({
  state,
  marked,
  onRetry,
  onProblemRead,
}: {
  state: DoorState
  marked: JustMarked | null
  onRetry: () => void
  onProblemRead: () => void
}) {
  const keyboard = useKeyboardHeight()
  const waiting = state.waiting.size

  return (
    <div
      style={keyboard ? { bottom: keyboard + 8 } : undefined}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(70px+env(safe-area-inset-bottom))] z-30 lg:bottom-6 lg:left-60 print:hidden"
    >
      <div className="mx-auto max-w-6xl px-3 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-8 lg:px-8">
        <div className="mx-auto w-full max-w-lg space-y-2 [&>*]:pointer-events-auto">
          {waiting > 0 ? (
            <p className="rounded-lg border-2 border-dashed border-foreground bg-secondary px-3.5 py-2 text-sm font-bold leading-snug">
              {state.noSignal && "No signal. "}
              {waiting === 1 ? "1 check-in is" : `${waiting} check-ins are`} waiting on this phone.
            </p>
          ) : (
            state.error &&
            state.people && (
              <div className="overflow-hidden rounded-lg border-2 border-foreground">
                <StaleNote message="Couldn't refresh the list." onRetry={onRetry} />
              </div>
            )
          )}
          {state.problem && (
            <div role="alert" className="flex items-center gap-1 rounded-xl border-2 border-destructive bg-card py-1.5 pl-4 pr-1.5">
              <p className="min-w-0 flex-1 break-words py-1 text-[15px] font-bold leading-snug text-destructive">{state.problem}</p>
              <Close label="Close this message" onClick={onProblemRead} />
            </div>
          )}
          {marked && (
            <div className="on-ink flex items-center gap-1 rounded-2xl bg-foreground py-2 pl-4 pr-1.5 text-background">
              <div className="min-w-0 flex-1 py-0.5 leading-snug">
                <p className="line-clamp-2 break-words text-[17px] font-extrabold leading-tight">{marked.title}</p>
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
          )}
        </div>
      </div>
    </div>
  )
}
