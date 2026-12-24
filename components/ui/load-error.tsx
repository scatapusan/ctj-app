import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** It failed, which is not the same as being empty. Says why and offers another go. */
export function LoadError({ message, onRetry, className }: { message: string; onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("rounded-2xl border-2 border-destructive bg-card px-5 py-6 text-center", className)}>
      <p className="font-bold">{message}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}

/** A quieter note when a refresh failed but there is still a list to look at. */
export function StaleNote({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <p role="status" className="flex items-center justify-between gap-3 rounded-lg bg-secondary px-3.5 py-2 text-sm font-bold">
      <span>{message} This may be out of date.</span>
      <button type="button" onClick={onRetry} className="min-h-11 shrink-0 underline underline-offset-4">
        Refresh
      </button>
    </p>
  )
}
