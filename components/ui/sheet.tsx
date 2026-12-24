"use client"

import * as React from "react"
import * as Dialog from "@radix-ui/react-dialog"

import { useBackToClose } from "@/lib/use-back-to-close"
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

/**
 * The one dialog. A sheet from the bottom on phones, centred on a desk.
 *
 * It renders at the end of the page rather than inside whatever opened it: the
 * old dialogs sat inside a spaced layout, inherited its margin, and left a
 * bright strip across the top. Focus is kept inside, Escape and Android's Back
 * close it, and focus goes back to the button that opened it.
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
  const opener = React.useRef<Element | null>(null)
  useBackToClose(open, { canClose: dismissible, onClose })
  // While a question is open on top (see confirm-dialog), it answers alone.
  const staysOpen = () => !dismissible || document.querySelector("[role=alertdialog]") !== null
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim-in fixed inset-0 z-50 bg-foreground/60" />
        <Dialog.Content
          className={cn(
            "sheet-in fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col rounded-t-2xl border-2 border-b-0 border-foreground bg-background outline-none",
            "sm:inset-x-4 sm:bottom-auto sm:top-1/2 sm:mx-auto sm:max-h-[86dvh] sm:rounded-2xl sm:border-b-2 sm:[translate:0_-50%]",
            size === "sm" && "sm:max-w-sm",
            size === "md" && "sm:max-w-lg",
            size === "lg" && "sm:max-w-2xl",
          )}
          onInteractOutside={(event) => staysOpen() && event.preventDefault()}
          onEscapeKeyDown={(event) => staysOpen() && event.preventDefault()}
          onOpenAutoFocus={() => {
            opener.current = document.activeElement
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const next = focusAfter?.()
            if (next) next.focus()
            else if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true })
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
                <Dialog.Description className="mt-1 text-[15px] text-muted-foreground">{description}</Dialog.Description>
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
          <div className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5", hideTitle && "pt-5")}>
            {children}
          </div>
          {footer && (
            <div className="border-t-2 border-foreground px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4">{footer}</div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
