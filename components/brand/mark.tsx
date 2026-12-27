import { cn } from "@/lib/utils"

/** The CTJ disc. The only logo in the app, until the church has a drawn one. */
export function Mark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-10 shrink-0 select-none items-center justify-center rounded-full border-2 border-edge bg-primary text-[13px] font-black tracking-[-0.02em] text-primary-foreground",
        className,
      )}
    >
      CTJ
    </span>
  )
}
