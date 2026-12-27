"use client"

import * as React from "react"
import * as Dialog from "@radix-ui/react-dialog"

import { useCoversThePage } from "@/lib/open-sheets"
import { useBackToClose } from "@/lib/use-back-to-close"
import { useCursorBack } from "@/lib/use-cursor-back"
import { cn } from "@/lib/utils"

interface SheetProps {
  open: boolean
  onClose: () => void
  title: React.ReactNode
  /** One line under the title. */
  description?: React.ReactNode
  /** Keep the title for screen readers only, when the content opens with its own heading. */
  hideTitle?: boolean
  /** Buttons that stay in view while the content scrolls. */
  footer?: React.ReactNode
  size?: "sm" | "md" | "lg"
  /** Set false when closing by accident would lose something. */
  dismissible?: boolean
  /** Where focus goes when it closes, for when the button that opened it is gone. */
  focusAfter?: () => HTMLElement | null
  children?: React.ReactNode
}

/** How tall a dialog may get, and where it sits on a desk. Shared with confirm-dialog. */
export const DIALOG_BOX = "max-h-sheet sm:inset-y-0 sm:my-auto sm:h-fit sm:max-h-sheet-desk"

/** A message on top of everything can be tapped without closing what's under it. */
export const onAMessage = (event: { target: EventTarget | null }) =>
  event.target instanceof Element && event.target.closest("[data-sonner-toaster]") !== null

/**
 * The one dialog. A sheet from the bottom on phones, centered on a desk.
 *
 * It renders at the end of the page rather than inside whatever opened it, so
 * it takes nothing from the layout there. Focus is kept inside, Escape and
 * Android's Back close it, and focus goes back to the button that opened it.
 */
export function Sheet({
  open,
  onClose,
  title,
  description,
  hideTitle,
  footer,
  size = "md",
  dismissible = true,
  focusAfter,
  children,
}: SheetProps) {
  // Radix only knows how to go back to its own trigger button, and there isn't one.
  const giveCursorBack = useCursorBack(open)
  const openedAt = React.useRef(0)
  React.useEffect(() => {
    if (open) openedAt.current = performance.now()
  }, [open])
  useBackToClose(open, { canClose: dismissible, onClose })
  useCoversThePage(open)
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay
          // A tap beside a sheet that stays open leaves the cursor in its box, and the keyboard up.
          onMouseDown={(event) => event.preventDefault()}
          className="scrim-in fixed inset-0 z-50 bg-scrim/60"
        />
        <Dialog.Content
          className={cn(
            "sheet-in fixed inset-x-0 bottom-0 z-50 flex flex-col rounded-t-2xl border-2 border-b-0 border-edge bg-background outline-none",
            "sm:inset-x-4 sm:mx-auto sm:rounded-2xl sm:border-b-2",
            DIALOG_BOX,
            size === "sm" && "sm:max-w-sm",
            size === "md" && "sm:max-w-lg",
            size === "lg" && "sm:max-w-2xl",
          )}
          onInteractOutside={(event) => {
            // The second tap of a double tap lands beside the sheet that the first one opened.
            const tooSoon = performance.now() - openedAt.current < 700
            if (!dismissible || tooSoon || onAMessage(event)) event.preventDefault()
          }}
          onEscapeKeyDown={(event) => !dismissible && event.preventDefault()}
          onOpenAutoFocus={(event) => {
            // Only asked when nothing in here has the cursor yet. A box with autoFocus has, unless there's a sheet
            // under this one, as when saving something takes a PIN: that one takes the cursor back. React leaves
            // no trace of autoFocus in the page, so our boxes do.
            const box = (event.currentTarget as HTMLElement).querySelector<HTMLElement>("[data-autofocus]")
            if (!box) return
            event.preventDefault()
            box.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            giveCursorBack(focusAfter?.())
          }}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div
            className={cn(
              "flex items-start justify-between gap-3 px-5 pb-3 pt-4",
              hideTitle && "absolute right-0 top-0 z-10 p-2.5",
            )}
          >
            <div className={cn("min-w-0 pt-1.5", hideTitle && "sr-only")}>
              <Dialog.Title className="title-lg">{title}</Dialog.Title>
              {description && (
                <Dialog.Description className="mt-1 text-[0.9375rem] text-muted-foreground">{description}</Dialog.Description>
              )}
            </div>
            {dismissible && (
              <Dialog.Close
                aria-label="Close"
                className="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full border-2 border-transparent bg-background hover:border-foreground"
              >
                <svg viewBox="0 0 16 16" className="size-4" aria-hidden="true">
                  <path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                </svg>
              </Dialog.Close>
            )}
          </div>
          <div
            data-sheet-body=""
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain px-5",
              footer ? "pb-5" : "pb-[max(20px,env(safe-area-inset-bottom))]",
              hideTitle && "pt-5",
            )}
          >
            {children}
          </div>
          {footer && (
            <div className="border-t-2 border-edge px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
