import Link from "next/link"
import { EventPrint } from "@/components/brand/event-print"
import { Chevron } from "@/components/public/check-in/event-row"
import { PassageName } from "@/components/public/study/passage-name"
import type { EventStudy } from "@/lib/public-events"
import { cn } from "@/lib/utils"

/**
 * What we're reading, one tap from someone's pass: a lesson right at its
 * passage, or the chapter. For many it's the first Bible they ever follow along
 * in. It opens in a tab of its own, so the pass is still there when they're done.
 */
export function EventReading({ study: { slug, passage, href }, when, className }: { study: EventStudy; when: string; className?: string }) {
  return (
    <Link
      href={slug ? `${href}#read` : href}
      prefetch={false}
      target="_blank"
      className={cn(
        "flex items-stretch overflow-hidden rounded-xl border-2 border-foreground bg-card shadow-pop-sm hover:bg-secondary active:translate-x-0.5 active:translate-y-0.5 active:shadow-none",
        className,
      )}
    >
      <EventPrint seed={slug ?? passage} width={52} height={60} tile={12} className="w-[52px] shrink-0 border-r-2 border-foreground" />
      <span className="min-w-0 flex-1 self-center px-3 py-1.5">
        <span className="block text-sm font-bold leading-tight text-muted-foreground">{when}</span>
        <span className={cn("block font-black leading-tight tracking-[-0.02em]", passage.length > 22 ? "text-base" : "text-xl")}>
          <PassageName passage={passage} />
        </span>
        <span className="sr-only">Opens in a new tab</span>
      </span>
      <span className="grid place-items-center pr-3.5">
        <Chevron />
      </span>
    </Link>
  )
}
