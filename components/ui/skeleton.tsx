import { cn } from "@/lib/utils"

/** A grey bar. Say what is loading once, on the wrapper (see Loading), not on every bar. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("skeleton rounded-md bg-disabled", className)} />
}

/** Rows standing in for a list, announced once. */
export function Loading({ label, rows = 4, className }: { label: string; rows?: number; className?: string }) {
  return (
    <div role="status" className={cn("space-y-2", className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} aria-hidden="true" className="flex min-h-[68px] items-center gap-3 rounded-xl border-2 border-disabled bg-card px-3.5">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-1/4" />
          </div>
        </div>
      ))}
    </div>
  )
}
