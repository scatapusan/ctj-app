import { toast as sonnerToast, type ExternalToast } from "sonner"

type ToastAction = {
  label: string
  onClick: () => void
}

type ToastOptions = {
  /** One with the same id takes the place of the one that's up. */
  id?: string
  description?: string
  action?: ToastAction
  /** A second, quieter button beside it. */
  other?: ToastAction
  duration?: number
}

/** Long enough to notice that something needs undoing, and to reach the button. */
const WITH_A_BUTTON_MS = 10_000

function build(opts?: ToastOptions): ExternalToast | undefined {
  if (!opts) return undefined
  return {
    id: opts.id,
    description: opts.description,
    duration: opts.duration ?? (opts.action ? WITH_A_BUTTON_MS : undefined),
    action: opts.action
      ? { label: opts.action.label, onClick: opts.action.onClick }
      : undefined,
    cancel: opts.other,
  }
}

export const toast = {
  /** Gives back its id, to take it down early. */
  success(message: string, opts?: ToastOptions) {
    return sonnerToast.success(message, build(opts))
  },
  error(message: string, opts?: ToastOptions) {
    sonnerToast.error(message, build(opts))
  },
  warning(message: string, opts?: ToastOptions) {
    sonnerToast.warning(message, build(opts))
  },
  info(message: string, opts?: ToastOptions) {
    sonnerToast(message, build(opts))
  },
  /** Take down this one, or whatever is up. */
  dismiss(id?: string | number) {
    sonnerToast.dismiss(id)
  },
}
