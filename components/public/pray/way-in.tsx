import Link from "next/link"
import { PrayingHands } from "@/components/brand/praying-hands"
import { Chevron } from "@/components/public/check-in/event-row"
import { cn } from "@/lib/utils"

/** On the front page, for whoever never looks at the tabs. */
export function CanWePray({ className }: { className?: string }) {
  return (
    <Link
      href="/pray"
      prefetch={false}
      className={cn(
        "flex items-center gap-4 rounded-2xl border-2 border-foreground bg-card px-4 py-4 hover:bg-secondary active:bg-secondary",
        className,
      )}
    >
      <PrayingHands className="size-9 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="title-md block leading-tight">Can we pray for you?</span>
        <span className="mt-1 block text-[0.9375rem] font-semibold text-muted-foreground">Nobody will know it&apos;s you.</span>
      </span>
      <Chevron />
    </Link>
  )
}
