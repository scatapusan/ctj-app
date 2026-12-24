"use client"

import { useEffect, useRef } from "react"
import * as Dialog from "@radix-ui/react-dialog"

/**
 * The whole screen, for holding up or casting to a TV. It stays awake while it
 * is open: a phone going dark halfway through reading out the groups is the one
 * thing everybody in the room would notice.
 */
export function BigScreen({
  open,
  onClose,
  title,
  footer,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  footer?: React.ReactNode
  children: React.ReactNode
}) {
  const opener = useRef<Element | null>(null)

  useEffect(() => {
    if (!open || !("wakeLock" in navigator)) return
    let lock: WakeLockSentinel | null = null
    let done = false
    navigator.wakeLock.request("screen").then(
      (next) => {
        if (done) void next.release()
        else lock = next
      },
      () => {}, // Low battery can refuse. The screen just dims as usual.
    )
    return () => {
      done = true
      void lock?.release()
    }
  }, [open])

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Content
          aria-describedby={undefined}
          // Radix only gives focus back to a Trigger, and this is opened from the address.
          onOpenAutoFocus={() => {
            opener.current = document.activeElement
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (opener.current instanceof HTMLElement) opener.current.focus()
          }}
          className="fixed inset-0 z-50 flex flex-col bg-background outline-none"
        >
          <div className="flex items-center justify-between gap-3 border-b-2 border-foreground py-2 pl-4 pr-2 lg:pl-8 lg:pr-6">
            <Dialog.Title className="title-md min-w-0 truncate">{title}</Dialog.Title>
            <Dialog.Close className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 font-extrabold hover:bg-muted">
              Close
              <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </Dialog.Close>
          </div>
          <div className="relative min-h-0 flex-1 overflow-y-auto">{children}</div>
          {footer && (
            <div className="border-t-2 border-foreground px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
