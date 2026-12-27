"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Button } from "@/components/ui/button"
import { DIALOG_BOX, onAMessage } from "@/components/ui/sheet"
import { useCoversThePage } from "@/lib/open-sheets"
import { useBackToClose } from "@/lib/use-back-to-close"
import { useCursorBack } from "@/lib/use-cursor-back"
import { cn } from "@/lib/utils"

/**
 * The one "are you sure", for everything that changes stored data.
 *
 *   * It names the PERSON or RECORD. "Mark Juan Dela Cruz attended?" answers the
 *     question a leader really has: did I tap the right row?
 *   * Cancel takes focus, so Enter and a stray tap both do nothing.
 *   * Cancel and Confirm are far apart and full height, because the slip this
 *     prevents is a thumb on a phone.
 *   * Anything that can't be undone says so, in plain words.
 */

export type ConfirmTone = "destructive" | "default"

export interface ConfirmOptions {
  /** Short question naming the record: "Cancel Juan Dela Cruz's registration?" */
  title: string
  /** What will actually happen, and whether it can be undone. */
  body?: React.ReactNode
  /** Verb for the confirm button: "Cancel registration", "Mark attended". */
  confirmLabel: string
  cancelLabel?: string
  /** 'destructive' for anything that loses data or cannot be undone. */
  tone?: ConfirmTone
  /** It comes up by itself, a moment after the tap it's about, and maybe right under the next one. */
  byItself?: boolean
}

/** Nobody has read a question sooner. */
const A_MOMENT_MS = 700

type Pending = ConfirmOptions

/**
 * Ask for confirmation and await the answer:
 *
 *   const { confirm, confirmDialog } = useConfirm()
 *   if (!(await confirm({ title: "…", confirmLabel: "…" }))) return
 *   // …and render {confirmDialog} once, anywhere in the tree.
 *
 * Resolving to false on cancel means every call site reads as a guard clause,
 * so an action can never proceed by forgetting to handle the "no" branch.
 */
export function useConfirm() {
  const [pending, setPending] = useState<Pending | null>(null)
  // The resolver lives in a ref, not in state: settling inside a state updater
  // would fire the side effect twice under StrictMode's double-invoke.
  const resolveRef = useRef<((confirmed: boolean) => void) | null>(null)

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise<boolean>((resolve) => {
      // A second ask while one is open answers the first with "no" rather than
      // stranding its caller waiting on a promise nothing will ever settle.
      resolveRef.current?.(false)
      resolveRef.current = resolve
      setPending(options)
    })
  }, [])

  const settle = useCallback((confirmed: boolean) => {
    const resolve = resolveRef.current
    resolveRef.current = null
    setPending(null)
    resolve?.(confirmed)
  }, [])

  // A caller that unmounts mid-question must not leave an unsettled promise.
  useEffect(() => {
    return () => resolveRef.current?.(false)
  }, [])

  const confirmDialog = pending ? (
    <ConfirmDialog
      title={pending.title}
      body={pending.body}
      confirmLabel={pending.confirmLabel}
      cancelLabel={pending.cancelLabel}
      tone={pending.tone}
      byItself={pending.byItself}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  ) : null

  return { confirm, confirmDialog }
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "destructive",
  byItself = false,
  onConfirm,
  onCancel,
}: ConfirmOptions & { onConfirm: () => void; onCancel: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null)
  const giveCursorBack = useCursorBack(true)
  const [since] = useState(() => performance.now())
  useBackToClose(true, { canClose: true, onClose: onCancel })
  useCoversThePage(true)

  return (
    <Dialog.Root open onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay className="scrim-in fixed inset-0 z-[70] bg-foreground/60" />
        <Dialog.Content
          role="alertdialog"
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            cancel.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            giveCursorBack()
          }}
          onInteractOutside={(event) => onAMessage(event) && event.preventDefault()}
          className={cn(
            "sheet-in fixed inset-x-0 bottom-0 z-[70] mx-auto w-full max-w-md space-y-5 overflow-y-auto rounded-t-2xl border-2 border-b-0 border-foreground bg-background px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-6 outline-none sm:rounded-2xl sm:border-b-2",
            DIALOG_BOX,
          )}
          {...(body ? {} : { "aria-describedby": undefined })}
        >
          <div className="space-y-2">
            <Dialog.Title className="title-lg">{title}</Dialog.Title>
            {body && (
              <Dialog.Description asChild>
                <div className="text-[0.9375rem] text-muted-foreground">{body}</div>
              </Dialog.Description>
            )}
          </div>

          {/* On a phone Cancel is at the very bottom, where a resting thumb lands. */}
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button ref={cancel} variant="outline" onClick={onCancel} className="w-full sm:w-auto">
              {cancelLabel}
            </Button>
            <Button
              variant={tone === "destructive" ? "destructive" : "default"}
              onClick={() => (!byItself || performance.now() - since > A_MOMENT_MS) && onConfirm()}
              className="w-full sm:w-auto"
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
